"""Robustesse réseau et pertinence des références (moteur 4) — tests HORS LIGNE.

Pannes SIMULÉES (transport httpx factice, fonctions réseau remplacées) et réponses réelles
enregistrées (tests/data/crossref, tests/data/contenus). Ce qui est prouvé : une panne n'est
jamais mise en cache ni tenue pour une erreur du texte, l'analyse est marquée « dégradée » avec la
cause, les données sont rafraîchies dès que le service répond, et une référence valide mais sans
rapport n'apporte aucun point. L'accès réel à Crossref et Europe PMC est testé dans test_reseau.py.
"""

from dataclasses import replace

import httpx
import pytest

from app.config import settings
from app.services import contenus, references
from test_verification import SYSTEME, aff, ia, sans_ia

TELECHARGER_CROSSREF = references.telecharger_crossref
FLUIDS = "10.3390/fluids3040068"
NEJM = "10.1056/nejmoa2034577"
TEXTE_FLUIDS = ("Dans une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068), le bâtiment combinait "
                "ventilation naturelle nocturne et refroidissement évaporatif indirect.")
TEXTE_NEJM = "Selon l’essai publié en 2020 (DOI : 10.1056/NEJMoa2034577), le vaccin était efficace à 95 %."


# --------------------------------------------------------------------------- nouvelles tentatives


class Serveur:
    """Transport httpx qui rend, dans l'ordre, les réponses ou exceptions prévues."""

    def __init__(self, *issues):
        self.issues = list(issues)
        self.appels = 0

    def __call__(self, requete):
        self.appels += 1
        x = self.issues.pop(0) if len(self.issues) > 1 else self.issues[0]
        if isinstance(x, Exception):
            raise x
        return x


def requete(serveur, timeout=None):
    c = httpx.Client(transport=httpx.MockTransport(serveur))
    return references.avec_reessais(lambda: c.get("https://exemple.test/"), settings, timeout)


def test_coupure_reseau_puis_reponse():
    s = Serveur(httpx.ConnectError("coupé"), httpx.Response(200, text="ok"))
    assert requete(s).status_code == 200 and s.appels == 2


def test_quota_429_puis_reponse_respecte_retry_after(monkeypatch):
    attentes = []
    monkeypatch.setattr(references, "attendre", attentes.append)
    s = Serveur(httpx.Response(429, headers={"retry-after": "2"}), httpx.Response(200))
    assert requete(s).status_code == 200 and s.appels == 2 and 2.0 in attentes


def test_erreur_definitive_404_jamais_retentee():
    s = Serveur(httpx.Response(404))
    assert requete(s).status_code == 404 and s.appels == 1


def test_erreur_serveur_persistante_nombre_de_tentatives_borne():
    s = Serveur(httpx.Response(503))
    assert requete(s).status_code == 503 and s.appels == 1 + settings.reseau_reessais


def test_delai_court_retente_delai_long_non_retente():
    court = Serveur(httpx.ReadTimeout("lent"))
    with pytest.raises(references.Inaccessible, match="délai"):
        requete(court, timeout=10)
    assert court.appels == 1 + settings.reseau_reessais
    long = Serveur(httpx.ReadTimeout("lent"))
    with pytest.raises(references.Inaccessible, match="délai"):
        requete(long, timeout=40)
    assert long.appels == 1  # un délai de 40 s n'est pas doublé


def test_reessais_desactivables():
    s = Serveur(httpx.ConnectError("coupé"))
    c = httpx.Client(transport=httpx.MockTransport(s))
    with pytest.raises(references.Inaccessible):
        references.avec_reessais(lambda: c.get("https://exemple.test/"), replace(settings, reseau_reessais=0))
    assert s.appels == 1


def test_crossref_retente_avant_de_conclure(monkeypatch):
    s = Serveur(httpx.Response(502), httpx.Response(200, json={"message": {"DOI": FLUIDS, "title": ["T"]}}))
    monkeypatch.setattr(references, "client_http", lambda config, timeout=None: httpx.Client(transport=httpx.MockTransport(s)))
    assert TELECHARGER_CROSSREF(FLUIDS, settings)["title"] == ["T"] and s.appels == 2


# --------------------------------------------------------------------------- Crossref en panne


def test_panne_crossref_notice_de_secours_jamais_gardee_puis_rafraichie(monkeypatch):
    vraie = references.telecharger_crossref
    panne = {"active": True}

    def crossref(doi, config=None):
        if panne["active"]:
            raise references.Inaccessible("serveur injoignable (réseau)")
        return vraie(doi, config)

    monkeypatch.setattr(references, "telecharger_crossref", crossref)
    m = references.metadonnees(FLUIDS)
    # Notice de secours (fiche du musée), signalée comme provisoire, jamais mise en cache.
    assert (m.statut, m.origine, m.transitoire) == ("resolue", "catalogue", True)
    assert FLUIDS not in references._CACHE
    panne["active"] = False
    m2 = references.metadonnees(FLUIDS)
    assert (m2.statut, m2.origine, m2.transitoire) == ("resolue", "crossref", False) and len(m2.auteurs) == 3
    assert references._CACHE[FLUIDS][1] is m2


def test_panne_crossref_doi_hors_catalogue_non_verifie_sans_cache():
    # Ce DOI n'a pas de fiche au musée ; la fixture rend Crossref injoignable pour un DOI non enregistré.
    m = references.metadonnees("10.1234/inconnu.2024")
    assert (m.statut, m.transitoire) == ("inaccessible", True) and "pas une erreur du texte" in m.message
    assert "10.1234/inconnu.2024" not in references._CACHE


def test_analyse_pendant_une_panne_crossref_degradee_et_expliquee(monkeypatch):
    def panne(doi, config=None):
        raise references.Inaccessible("serveur injoignable (réseau)")

    monkeypatch.setattr(references, "telecharger_crossref", panne)
    r = sans_ia("Selon une étude (DOI : 10.1234/inconnu.2024), la façade réduit la température de 8 °C.")
    ref = r.references[0]
    assert ref.statut == "inaccessible" and ref.transitoire
    # Jamais une contradiction : la référence n'est simplement pas vérifiée.
    assert r.affirmations[0].verification.statut != "contredite"
    d = next(x for x in r.degradations if x.code == "registre_injoignable")
    assert d.service == "crossref" and d.transitoire and r.etat == "degradee"
    pannes = [p for p in r.incertitudes if p.categorie == "panne_externe"]
    assert pannes and pannes[0].service == "Registre Crossref" and "Relancer" in pannes[0].pour_verifier
    # Une analyse dégradée ne peut pas être « bien documentée » (plafond 64 %).
    assert r.fiabilite.score <= 0.64


def test_doi_definitivement_inexistant_garde_en_cache(monkeypatch):
    monkeypatch.setattr(references, "telecharger_crossref", lambda doi, config=None: None)
    monkeypatch.setattr(references, "doi_existe", lambda doi, config=None: False)
    m = references.metadonnees("10.9999/inexistant.2024.001")
    assert (m.statut, m.transitoire) == ("introuvable", False)
    assert "10.9999/inexistant.2024.001" in references._CACHE  # réponse définitive du registre : gardée


# --------------------------------------------------------------------------- Europe PMC en panne


def test_panne_europe_pmc_non_gardee_puis_lue(monkeypatch):
    vraie = contenus.chercher_europepmc
    panne = {"active": True}

    def epmc(doi, config=None):
        if panne["active"]:
            raise references.Inaccessible("délai de réponse dépassé")
        return vraie(doi, config)

    monkeypatch.setattr(contenus, "chercher_europepmc", epmc)
    r = sans_ia(TEXTE_NEJM)
    ref = r.references[0]
    epmc_c = [c for c in ref.contenus if c.origine == "europepmc"]
    assert epmc_c and all(c.transitoire and c.statut != "consulte" for c in epmc_c)
    assert any(d.code == "contenu_injoignable" and d.transitoire for d in r.degradations) and r.etat == "degradee"
    assert NEJM not in contenus._CACHE  # l'échec n'est pas gardé
    panne["active"] = False
    r2 = sans_ia(TEXTE_NEJM)
    assert any(c.origine == "europepmc" and c.statut == "consulte" for c in r2.references[0].contenus)
    assert not any(d.code == "contenu_injoignable" for d in r2.degradations)


def test_delai_de_lecture_des_articles_plus_long_que_celui_du_registre():
    assert settings.contenu_timeout >= 40 and settings.contenu_timeout > settings.doi_timeout


# --------------------------------------------------------------------------- pertinence d'une référence


def test_reference_pertinente_apporte_des_points():
    extraction = {"resume": "Une étude.", "affirmations": [
        aff("Dans une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068)", "reference", source=True),
        aff("le bâtiment combinait ventilation naturelle nocturne et refroidissement évaporatif indirect", "fait"),
    ]}
    jugements = {"verifications": [{"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": SYSTEME}]}
    r, _ = ia(TEXTE_FLUIDS, extraction, jugements)
    ref = r.references[0]
    assert ref.pertinente is True
    refs = next(a for a in r.fiabilite.axes if a.cle == "references")
    assert refs.alpha > 1 and refs.beta == 1  # éléments conformes comptés, aucune erreur
    assert any("confirmé" in v for v in r.verifie)


def test_reference_valide_sans_rapport_zero_point_et_incertitude_precise():
    texte = ("Une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068) montre que le vaccin BNT162b2 "
             "protège contre la Covid-19.")
    extraction = {"resume": "Une étude.", "affirmations": [
        aff("Une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068)", "reference", source=True),
        aff("montre que le vaccin BNT162b2 protège contre la Covid-19", "resultat"),
    ]}
    jugements = {"verifications": [{"affirmation_id": 2, "statut": "non_verifiable",
                                    "explication": "L’article porte sur la ventilation d’une école."}]}
    r, _ = ia(texte, extraction, jugements)
    ref = r.references[0]
    assert ref.statut == "resolue" and ref.pertinente is False
    # DOI, année et revue exacts : aucun point (la référence ne prouve rien de ce que le texte affirme).
    refs = next((a for a in r.fiabilite.axes if a.cle == "references"), None)
    assert refs is None or refs.alpha == 1
    p = next(x for x in r.incertitudes if x.categorie == "reference_non_pertinente")
    assert FLUIDS in p.service and p.importance == "importante" and "aucun point" in p.raison
    # Même texte sans la référence : le score n'est pas plus bas (la référence n'apportait rien).
    sans_ref = texte.replace(" (DOI : 10.3390/fluids3040068)", "")
    r2, _ = ia(sans_ref, {"resume": "Une étude.", "affirmations": [
        aff("Une étude publiée en 2018 dans la revue Fluids", "reference", source=True),
        aff("montre que le vaccin BNT162b2 protège contre la Covid-19", "resultat")]}, jugements)
    assert r.fiabilite.score <= r2.fiabilite.score + 0.1


def test_doi_mal_forme_signale():
    r = sans_ia("Une étude (DOI : 10.abc/xyz) montre une baisse de 8 °C.")
    ref = r.references[0]
    assert ref.statut == "invalide" and r.affirmations[0].verification.statut != "confirmee"
