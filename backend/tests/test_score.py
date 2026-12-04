"""Score et classification (moteur 4) — tests HORS LIGNE, IA SIMULÉE.

Jugements de l'IA fixés à la main ; notices et articles : réponses réelles enregistrées. On teste
ce que le SERVEUR calcule à partir de résultats structurés : statuts, plafonds, catégorie, bornes.
"""

import pytest

from app.config.methode import METHODE
from app.schemas.analysis import Axe
from app.services import fiabilite
from test_verification import EFFECTIFS, EFFICACITE, SYSTEME, TEXTE_F, aff, ia, sans_ia

VERIF = METHODE["verification"]
FLUIDS_TEXTE = ("Dans une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068), le bâtiment combinait "
                "ventilation naturelle nocturne et refroidissement évaporatif indirect. Selon moi, c’est la plus belle école "
                "d’Europe. Ce système suffira donc à rafraîchir toutes les écoles du monde.")


def axe(r, cle):
    return next((a for a in r.fiabilite.axes if a.cle == cle), None)


def plafonds(r):
    return [p.valeur for p in r.fiabilite.decomposition.plafonds]


# --------------------------------------------------------------------------- catégories d'affirmations


def test_opinion_et_extrapolation_classees_et_jamais_confirmees():
    extraction = {"resume": "Une école.", "affirmations": [
        aff("Dans une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068)", "reference", source=True),
        aff("le bâtiment combinait ventilation naturelle nocturne et refroidissement évaporatif indirect", "fait"),
        aff("Selon moi, c’est la plus belle école d’Europe", "opinion"),
        aff("Ce système suffira donc à rafraîchir toutes les écoles du monde", "extrapolation"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": SYSTEME},
        {"affirmation_id": 4, "statut": "confirmee", "document_id": "D1", "citation": SYSTEME},  # l'IA est trop généreuse
    ]}
    r, _ = ia(FLUIDS_TEXTE, extraction, jugements)
    opinion, extrapolation = r.affirmations[2], r.affirmations[3]
    assert opinion.type == "opinion" and opinion.verification.portee == "non_factuelle"
    assert opinion.verification.statut == "non_verifiable" and not opinion.verification.centrale
    # Une source sur un bâtiment ne confirme pas une généralisation à « toutes les écoles du monde ».
    assert extrapolation.type == "extrapolation" and extrapolation.verification.statut == "partiellement_confirmee"
    assert extrapolation.verification.centrale
    cats = {p.categorie: p for p in r.incertitudes}
    assert cats["opinion"].affirmation_id == 3 and cats["extrapolation"].affirmation_id == 4
    assert "généralisation" in cats["extrapolation"].pour_verifier
    # L'opinion n'est comptée ni dans les affirmations scientifiques ni contre la méthode du texte.
    assert not any(o.passage and o.passage.texte.startswith("Selon moi") for a in r.fiabilite.axes
                   if a.cle in ("methode", "portee") for o in a.observations)


def test_affirmation_chiffree_avec_doi_reste_une_affirmation_chiffree():
    texte = "Une étude (DOI : 10.3390/fluids3040068) a mesuré une baisse de 8 °C dans les salles de classe."
    r = sans_ia(texte)
    a = r.affirmations[0]
    assert a.type == "nombre"  # la présence du DOI ne la transforme pas en simple référence
    assert a.verification.portee in ("mixte", "scientifique") and a.verification.centrale


@pytest.mark.parametrize("cle", ["fait", "resultat", "nombre", "date", "reference", "opinion", "interpretation", "extrapolation"])
def test_categories_demandees_acceptees(cle):
    from app.schemas.analysis import TypeAffirmation
    assert cle in TypeAffirmation.__args__


# --------------------------------------------------------------------------- forme du texte


def test_absence_de_sensationnalisme_n_est_pas_une_preuve():
    r = sans_ia("La ventilation nocturne a été mesurée dans une école.")
    for cle in ("ton", "pression", "coherence"):
        x = axe(r, cle)
        assert x.alpha == 1 and x.moyenne == 0.5, cle  # aucun point « pour » sans indice positif


def test_sensationnalisme_compte_contre():
    r = sans_ia("C’est prouvé : cette façade incroyable garantit 100 % de confort partout, partagez vite !")
    assert axe(r, "ton").beta > 1 and axe(r, "ton").moyenne < 0.5


# --------------------------------------------------------------------------- plafonds et contradictions


def test_affirmation_centrale_contredite_plafond_40():
    extraction = {"resume": "Essai.", "affirmations": [
        aff("Un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("a comparé 21 720 participants vaccinés à 21 728 participants sous placebo", "nombre"),
        aff("Le vaccin BNT162b2 était efficace à 95 % pour prévenir la Covid-19", "resultat"),
        aff("Il protège 100 % des personnes vaccinées", "resultat"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": EFFECTIFS,
         "valeurs": [{"valeur_texte": "21 720", "valeur_source": "21,720", "statut": "confirmee"},
                     {"valeur_texte": "21 728", "valeur_source": "21,728", "statut": "confirmee"}]},
        {"affirmation_id": 3, "statut": "confirmee", "document_id": "D1", "citation": EFFICACITE,
         "valeurs": [{"valeur_texte": "95 %", "valeur_source": "95%", "statut": "confirmee"}]},
        {"affirmation_id": 4, "statut": "contredite", "document_id": "D1", "citation": EFFICACITE,
         "valeurs": [{"valeur_texte": "100 %", "valeur_source": "95%", "statut": "contredite"}]},
    ]}
    r, _ = ia(TEXTE_F, extraction, jugements)
    assert VERIF["plafond_contradiction_centrale"] in plafonds(r) and r.fiabilite.score <= 0.4
    assert r.fiabilite.categorie == "peu_documente"
    assert any(p.categorie == "plafond" for p in r.incertitudes)


def test_analyse_degradee_jamais_bien_documentee():
    r = sans_ia("Dans une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068), la saison de "
                "rafraîchissement de 2017 a été suivie.")
    assert r.etat == "degradee" and r.fiabilite.score <= VERIF["plafond_degradee"]
    assert r.fiabilite.categorie != "bien_documente"
    assert any("analyse dégradée" in x for x in r.fiabilite.raisons)  # la raison est dite, même si le plafond ne coupe pas


def test_plafond_degrade_coupe_un_score_eleve():
    from app.schemas.analysis import Degradation
    d = fiabilite.decomposer([])
    tous = fiabilite.plafonds(d, [], [Degradation(service="crossref", code="registre_injoignable", message="panne", transitoire=True)])
    assert VERIF["plafond_degradee"] in [x.valeur for x in tous]


# --------------------------------------------------------------------------- catégorie, bornes, fourchette


@pytest.mark.parametrize("score, pct, cat", [
    (0.6449, 64, "a_verifier"), (0.6451, 65, "bien_documente"), (0.65, 65, "bien_documente"),
    (0.4049, 40, "peu_documente"), (0.4051, 41, "a_verifier"), (0.0, 0, "peu_documente"), (1.0, 100, "bien_documente"),
])
def test_categorie_calculee_sur_le_pourcentage_affiche(score, pct, cat):
    assert fiabilite.arrondi_pourcent(score) == pct and fiabilite.categorie(score) == cat


def _axes(moyenne):
    return [Axe(cle="source", libelle="s", question="q", poids=1, alpha=1, beta=1, moyenne=moyenne, observations=[])]


@pytest.mark.parametrize("moyenne", [-0.3, 1.7])
def test_score_borne_entre_0_et_100(moyenne):
    f = fiabilite.combiner(_axes(moyenne), "ia")
    assert 0 <= f.score <= 1 and 0 <= f.pourcentage <= 100
    assert 0 <= f.incertitude.bas_pourcentage <= f.incertitude.haut_pourcentage <= 100


def test_fourchette_bornee_par_le_plafond():
    f = fiabilite.combiner(_axes(0.9), "ia", plafond=0.6)
    assert f.score == 0.6 and f.incertitude.haut_pourcentage <= 60 and f.incertitude.bas_pourcentage <= 60


def test_aucun_minimum_artificiel():
    f = fiabilite.combiner(_axes(0.1), "ia")
    assert f.score == pytest.approx(0.1) and f.plancher is None
    assert "plancher_source" not in VERIF


def test_poids_normalises_par_les_axes_presents():
    axes = [Axe(cle="source", libelle="s", question="q", poids=0.25, alpha=1, beta=1, moyenne=1.0, observations=[]),
            Axe(cle="preuves", libelle="p", question="q", poids=0.6, alpha=1, beta=1, moyenne=0.0, observations=[])]
    f = fiabilite.combiner(axes, "ia")
    assert f.score == pytest.approx(0.25 / 0.85)
