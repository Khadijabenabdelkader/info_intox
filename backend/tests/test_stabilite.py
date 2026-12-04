"""Stabilité des résultats (moteur 4) — tests HORS LIGNE, IA SIMULÉE.

Ce que ces tests prouvent : le serveur relit une extraction validée au lieu de rappeler l'IA, ne
relit jamais une autre version du moteur, un autre modèle ou un autre texte, ne met jamais en cache
une erreur, et ne réutilise jamais une analyse dégradée par une panne passagère comme résultat
complet. Ce qu'ils ne prouvent PAS : que la vraie IA (Groq) répond la même chose deux fois — un
modèle hébergé n'est pas garanti déterministe, même en température 0 avec une graine ; c'est
précisément pour cela que le cache existe.
"""

import json
from dataclasses import replace
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.config.methode import METHODE
from app.main import app
from app.routes import analysis as route
from app.schemas.analysis import AnalyseLlm, AnalyzeRequest
from app.services import extractions
from app.services.groq_service import ErreurAnalyse, ServiceGroq, get_service_groq

client = TestClient(app)
TITRE = "Ventilation et sommeil"
TEXTE = "Selon un blogueur, ouvrir la fenêtre la nuit fait baisser la température de la chambre de 5 °C."


class IaVariable:
    """IA simulée qui répond différemment à chaque appel (comme un modèle non déterministe)."""

    def __init__(self, modele="faux-modele", panne: ErreurAnalyse | None = None):
        self.modele = modele
        self.appels = 0
        self.panne = panne

    def analyser(self, titre, texte):
        self.appels += 1
        if self.panne:
            raise self.panne
        extrait = texte.split(",")[-1].strip().rstrip(".") if self.appels % 2 else texte.rstrip(".")
        return AnalyseLlm.model_validate({"resume": f"Réponse {'impaire' if self.appels % 2 else 'paire'} ({'x' * self.appels}).",
                                          "affirmations": [{"enonce": extrait, "extrait": extrait, "type": "nombre"}]})


QUOTA = ErreurAnalyse(429, "trop_de_demandes", "Le laboratoire est très sollicité.")


def rapport(ia, texte=TEXTE, titre=TITRE, **extra):
    return route.analyser(AnalyzeRequest(texte=texte, titre=titre, **extra), ia, settings)


def fichiers(dossier):
    return sorted(p.name for p in dossier.glob("*.json")) if dossier.exists() else []


# --------------------------------------------------------------------------- cache des extractions


def test_meme_texte_deux_fois_meme_extraction_et_meme_score(extractions_isolees):
    ia = IaVariable()
    a, b = rapport(ia), rapport(ia)
    # Sans cache, la 2ᵉ réponse de cette IA serait différente (autre extrait, autre résumé).
    assert ia.appels == 1 and (a.extraction_en_cache, b.extraction_en_cache) == (False, True)
    assert b.resume == a.resume == "Réponse impaire (x)."
    assert [x.enonce for x in b.affirmations] == [x.enonce for x in a.affirmations]
    assert b.fiabilite.model_dump() == a.fiabilite.model_dump() and b.etat == a.etat == "complete"
    assert [f for f in fichiers(extractions_isolees) if f.startswith("extraction_")] and len(fichiers(extractions_isolees)) == 1


def test_cache_conserve_apres_redemarrage(extractions_isolees):
    rapport(IaVariable())
    # « Redémarrage » : un nouveau service d'IA, aucun état en mémoire ; seul le fichier subsiste.
    neuve = IaVariable()
    r = rapport(neuve)
    assert neuve.appels == 0 and r.extraction_en_cache and r.resume == "Réponse impaire (x)."


@pytest.mark.parametrize("texte, titre", [
    (TEXTE.replace("5 °C", "6 °C"), TITRE),  # le texte change
    (TEXTE, "Ventilation et sommeil profond"),  # le titre change
    (TEXTE, None),
])
def test_texte_ou_titre_modifie_nouvelle_extraction(texte, titre):
    ia = IaVariable()
    rapport(ia)
    r = rapport(ia, texte=texte, titre=titre)
    assert ia.appels == 2 and not r.extraction_en_cache


def test_autre_modele_ou_autre_version_du_moteur_jamais_relu(monkeypatch, extractions_isolees):
    rapport(IaVariable())
    autre = IaVariable(modele="autre-modele")
    assert not rapport(autre).extraction_en_cache and autre.appels == 1
    monkeypatch.setitem(METHODE, "version", "9.9.9")
    ia = IaVariable()
    assert not rapport(ia).extraction_en_cache and ia.appels == 1


def test_entree_d_une_ancienne_version_ignoree_meme_si_la_cle_correspond(extractions_isolees):
    rapport(IaVariable())
    f = next(extractions_isolees.glob("extraction_*.json"))
    donnees = json.loads(f.read_text(encoding="utf-8"))
    donnees["version_moteur"] = "3.1.0"
    f.write_text(json.dumps(donnees), encoding="utf-8")
    ia = IaVariable()
    assert not rapport(ia).extraction_en_cache and ia.appels == 1


def test_fichier_de_cache_corrompu_ignore(extractions_isolees):
    rapport(IaVariable())
    next(extractions_isolees.glob("extraction_*.json")).write_text("{pas du json", encoding="utf-8")
    ia = IaVariable()
    r = rapport(ia)
    assert ia.appels == 1 and not r.extraction_en_cache and r.etat == "complete"


def test_erreur_de_l_ia_jamais_mise_en_cache(extractions_isolees):
    r = rapport(IaVariable(panne=QUOTA))
    assert r.mode == "regles" and r.etat == "degradee" and fichiers(extractions_isolees) == []
    d = next(x for x in r.degradations if x.service == "regles")
    assert d.transitoire and d.code == "trop_de_demandes"
    # Le service revient : l'IA est appelée (aucune réponse « en panne » relue).
    ia = IaVariable()
    r2 = rapport(ia)
    assert ia.appels == 1 and r2.mode == "ia" and r2.etat == "complete"


def test_regles_demandees_degradation_durable():
    r = rapport(IaVariable(), forcer_regles=True)
    assert r.etat == "degradee" and r.degradations[0].code == "regles_demandees" and not r.degradations[0].transitoire
    from app.services.archives_service import reutilisable
    assert not reutilisable(r)  # jamais rendue à la place d'une analyse par l'IA


def test_cache_desactivable(monkeypatch, extractions_isolees):
    monkeypatch.setattr(extractions, "settings", replace(settings, extractions_cache=False))
    ia = IaVariable()
    rapport(ia), rapport(ia)
    assert ia.appels == 2 and fichiers(extractions_isolees) == []


def test_jugement_de_verification_en_cache_et_lie_aux_documents():
    appels = []

    def verifier(demandes, documents):
        appels.append(1)
        return {"verifications": []}

    from app.services.verification import VerificationLlm

    for docs in ([{"id": "D1", "texte": "a"}], [{"id": "D1", "texte": "a"}], [{"id": "D1", "texte": "b"}]):
        extractions.avec_cache("verification", "m", "consignes", {"demandes": [1], "documents": docs}, VerificationLlm,
                               lambda d=docs: VerificationLlm.model_validate(verifier([1], d)))
    # Mêmes documents : relu ; document modifié (la source a changé) : jugement refait.
    assert len(appels) == 2


# --------------------------------------------------------------------------- paramètres envoyés à Groq


class FauxClient:
    def __init__(self):
        self.options = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))

    def create(self, **kw):
        self.options.append(kw)
        contenu = json.dumps({"resume": "r", "affirmations": []} if "verifications" not in str(kw["messages"][0]) else {"verifications": []})
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=contenu))])


def test_temperature_zero_et_graine_transmises_a_groq():
    config = replace(settings, groq_api_key="cle-de-test", ia_desactivee=False)
    service = ServiceGroq(config)
    faux = FauxClient()
    service._client = faux  # type: ignore[assignment]
    service.analyser("t", "texte")
    service.verifier([], [])
    extraction, verification = faux.options
    assert extraction["temperature"] == config.groq_temperature == 0
    assert extraction["seed"] == verification["seed"] == config.groq_seed is not None
    assert verification["temperature"] == 0


def test_graine_absente_si_desactivee():
    service = ServiceGroq(replace(settings, groq_api_key="cle-de-test", ia_desactivee=False, groq_seed=None))
    faux = FauxClient()
    service._client = faux  # type: ignore[assignment]
    service.analyser("t", "texte")
    assert "seed" not in faux.options[0]


# --------------------------------------------------------------------------- archives : dégradé, puis complet


@pytest.fixture
def ia_api():
    ia = IaVariable(panne=QUOTA)
    app.dependency_overrides[get_service_groq] = lambda: ia
    yield ia
    app.dependency_overrides.clear()


def poster():
    r = client.post("/api/analyze", json={"titre": TITRE, "texte": TEXTE})
    assert r.status_code == 200, r.text
    return r.json()


def test_analyse_degradee_conservee_jamais_reutilisee_puis_remplacee(ia_api, base_de_test):
    col = base_de_test["analyses"]
    # 1. Quota de l'IA épuisé : repli sur les règles, analyse dégradée archivée SANS empreinte de réutilisation.
    a = poster()
    assert a["etat"] == "degradee" and a["mode"] == "regles" and a["reutilise"] is False
    doc = col.find_one({"id": a["analyse_id"]})
    assert "content_hash" not in doc and doc["etat"] == "degradee" and doc["tentatives"] == 1
    # 2. Toujours en panne : nouvelle tentative (l'IA est rappelée), même document mis à jour.
    b = poster()
    assert ia_api.appels == 2 and b["reutilise"] is False and b["analyse_id"] == a["analyse_id"]
    assert col.count_documents({}) == 1 and col.find_one({"id": a["analyse_id"]})["tentatives"] == 2
    # 3. L'IA revient : analyse complète, nouveau document ; l'ancien est conservé et marqué remplacé.
    ia_api.panne = None
    c = poster()
    assert c["etat"] == "complete" and c["mode"] == "ia" and c["analyse_id"] != a["analyse_id"]
    assert col.count_documents({}) == 2
    assert col.find_one({"id": a["analyse_id"]})["remplacee_par"] == c["analyse_id"]
    # 4. Désormais, le résultat complet est réutilisé tel quel.
    d = poster()
    assert d["reutilise"] is True and d["analyse_id"] == c["analyse_id"] and ia_api.appels == 3
    # Les Archives montrent les deux enquêtes, avec leur état.
    liste = client.get("/api/analyses").json()["analyses"]
    etats = {x["id"]: (x["etat"], x.get("remplacee_par")) for x in liste}
    assert etats[a["analyse_id"]] == ("degradee", c["analyse_id"]) and etats[c["analyse_id"]] == ("complete", None)


def test_analyse_complete_ne_marque_pas_une_ancienne_analyse_complete(ia_api, base_de_test):
    col = base_de_test["analyses"]
    col.insert_one({"id": "ancienne", "empreinte_essai": "x", "etat": "complete"})
    ia_api.panne = None
    poster()
    assert "remplacee_par" not in col.find_one({"id": "ancienne"})
