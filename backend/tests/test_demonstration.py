"""Les trois exemples du Scanner, de bout en bout par l'API — tests HORS LIGNE.

Mode « règles locales » demandé (forcer_regles) : entièrement déterministe, aucune IA. Notices et
articles : réponses réelles enregistrées. Ce test vérifie que les résultats affichés sont cohérents
et justifiés ; il ne remplace pas une analyse par la vraie IA (essai réel fait à part).
"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from test_plancher_sources import exemples

client = TestClient(app)


@pytest.fixture
def resultats(base_de_test):
    res = []
    for e in exemples():
        r = client.post("/api/analyze", json={"titre": e["titre"], "texte": e["texte"], "forcer_regles": True})
        assert r.status_code == 200, r.text
        res.append(r.json())
    return res


def test_ordre_logique_des_trois_exemples(resultats):
    sourcé, garantie, facade = (r["fiabilite"] for r in resultats)
    # Le texte qui cite une étude réelle, confirmée en partie, devance les deux textes sans source.
    assert sourcé["pourcentage"] > max(garantie["pourcentage"], facade["pourcentage"])
    assert garantie["categorie"] == facade["categorie"] == "peu_documente"
    assert sourcé["categorie"] == "a_verifier"  # mode de secours : jamais « bien documenté »


def test_etat_et_incertitudes_specifiques(resultats):
    for r in resultats:
        assert r["etat"] == "degradee" and r["mode"] == "regles"
        assert r["degradations"][0]["code"] == "regles_demandees" and r["degradations"][0]["transitoire"] is False
        incertains = r["incertitudes"]
        assert incertains and incertains[0]["importance"] == "importante"
        # Chaque point dit l'affirmation (ou le service), le statut, la raison et ce qu'il faudrait.
        for p in incertains:
            assert p["statut"] and p["raison"] and p["pour_verifier"]
            assert p["affirmation"] or p["service"] or p["categorie"] == "plafond"
        cites = [p["affirmation"] for p in incertains if p["affirmation"]]
        assert cites and all(c in r["texte"] or len(c) > 10 for c in cites)


def test_exemple_1_ce_qui_a_ete_verifie(resultats):
    r = resultats[0]
    assert any("confirmé" in v for v in r["verifie"])
    ref = r["references"][0]
    assert ref["statut"] == "resolue" and ref["pertinente"] is True


def test_mode_de_secours_jamais_reutilise_mais_jamais_duplique(resultats, base_de_test):
    e = exemples()[1]
    r = client.post("/api/analyze", json={"titre": e["titre"], "texte": e["texte"], "forcer_regles": True}).json()
    # Une analyse par les règles n'est jamais rendue comme résultat d'une demande ultérieure (qui doit
    # pouvoir obtenir l'IA) ; refaite, elle met à jour le même document des Archives.
    assert r["reutilise"] is False and r["analyse_id"] == resultats[1]["analyse_id"]
    doc = base_de_test["analyses"].find_one({"id": r["analyse_id"]})
    assert "content_hash" not in doc and doc["tentatives"] == 2
    assert base_de_test["analyses"].count_documents({}) == 3
