"""Archives des enquêtes et des parties, dans la base MongoDB de test (mongomock).

Groq est simulé : ces réponses de test vérifient l'archivage, pas l'IA.
"""

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.main import app
from app.schemas.analysis import AnalyseLlm
from app.services import archives_service
from app.services.groq_service import get_service_groq

client = TestClient(app)
PROMESSE = "Cette façade réduit la température de 8 °C dans toutes les classes."
LIBRE = "Selon un blogueur, les montres connectées doublent le sommeil profond de tous les adultes."


class FauxGroq:
    modele = "faux-modele"

    def __init__(self):
        self.appels = 0

    def analyser(self, titre, texte):
        self.appels += 1
        return AnalyseLlm.model_validate({"resume": "Résumé de test.", "affirmations": [{"enonce": texte, "extrait": texte}]})


@pytest.fixture
def groq():
    faux = FauxGroq()
    app.dependency_overrides[get_service_groq] = lambda: faux
    yield faux
    app.dependency_overrides.clear()


def analyser(texte, fiche_id=None, titre=None, route="/api/analyze"):
    return client.post(route, json={"titre": titre, "texte": texte, "fiche_id": fiche_id})


def test_analyse_archivee_une_seule_fois(groq, base_de_test):
    r = analyser(PROMESSE, "facade-respirante", "La façade qui respire")
    assert r.status_code == 200
    corps = r.json()
    assert corps["analyse_id"] and corps["archivage"] is None
    assert groq.appels == 1 and base_de_test["analyses"].count_documents({}) == 1
    doc = base_de_test["analyses"].find_one({"id": corps["analyse_id"]})
    assert doc["texte"] == PROMESSE and doc["titre"] == "La façade qui respire"
    assert doc["origine"] == "musee" and doc["fiche_id"] == "facade-respirante"
    assert doc["proprietaire"] is None
    # Rapport complet conservé : affirmations, entités, critères et scores, preuves rattachées
    rapport = doc["rapport"]
    assert rapport["affirmations"][0]["evaluation"]["criteres"] and "entites" in rapport and rapport["preuves"]


def test_post_api_analyses_meme_traitement(groq, base_de_test):
    r = analyser(LIBRE, route="/api/analyses")
    assert r.status_code == 200 and r.json()["analyse_id"]
    assert groq.appels == 1 and base_de_test["analyses"].count_documents({}) == 1


def test_references_reelles_seulement(groq):
    """Analyse du musée : liens et sources réels. Texte libre sans correspondance : aucun lien inventé."""
    musee = client.get(f"/api/analyses/{analyser(PROMESSE, 'facade-respirante').json()['analyse_id']}").json()
    ref = musee["references_catalogue"][0]
    assert ref["fiche_id"] == "facade-respirante" and ref["affirmation_id"] == "facade-respirante-8c"
    fiche = client.get("/fiches/facade-respirante").json()
    assert [s["id"] for s in ref["sources"]] == [s["id"] for s in fiche["sources"] if s["affirmation_id"] == "facade-respirante-8c"]
    libre = client.get(f"/api/analyses/{analyser(LIBRE).json()['analyse_id']}").json()
    assert libre["origine"] == "libre" and libre["references_catalogue"] == [] and libre["rapport"]["preuves"] == []


def test_liste_lecture_et_suppression(groq):
    ids = [analyser(PROMESSE, "facade-respirante").json()["analyse_id"], analyser(LIBRE, titre="Montres").json()["analyse_id"]]
    liste = client.get("/api/analyses").json()
    assert liste["total"] == 2 and [a["id"] for a in liste["analyses"]] == ids[::-1]  # plus récente d'abord
    assert "texte" not in liste["analyses"][0] and liste["analyses"][0]["extrait"]
    lue = client.get(f"/api/analyses/{ids[1]}").json()
    assert lue["texte"] == LIBRE and lue["titre"] == "Montres" and lue["rapport"]["analyse_id"] == ids[1]
    assert client.delete(f"/api/analyses/{ids[1]}").status_code == 204
    assert client.get(f"/api/analyses/{ids[1]}").status_code == 404
    assert client.delete(f"/api/analyses/{ids[1]}").status_code == 404
    assert client.get("/api/analyses").json()["total"] == 1


def test_analyse_libre_jamais_ajoutee_au_catalogue(groq, base_de_test):
    avant = base_de_test["fiches"].count_documents({})
    analyser(LIBRE)
    assert base_de_test["fiches"].count_documents({}) == avant


def test_archivage_impossible_analyse_rendue_quand_meme(groq, monkeypatch):
    def panne(*a, **k):
        raise ServerSelectionTimeoutError("injoignable")
    monkeypatch.setattr(archives_service, "base", panne)
    r = analyser(LIBRE)
    assert r.status_code == 200 and r.json()["analyse_id"] is None
    assert "n’a pas pu être archivée" in r.json()["archivage"]


def test_archives_base_inaccessible_503(monkeypatch):
    def panne(*a, **k):
        raise ServerSelectionTimeoutError("injoignable")
    monkeypatch.setattr(archives_service, "base", panne)
    r = client.get("/api/analyses")
    assert r.status_code == 503 and r.json()["detail"]["code"] == "base_indisponible"


# ------------------------------------------------------------------ parties


def test_partie_corrigee_par_le_serveur(base_de_test):
    r = client.post("/api/parties", json={
        "fiche_id": "vaccin-arnm", "affirmation_id": "vaccin-arnm-100",
        "placements": {"polack-2020-nejm-pas-100": "contredit"}, "difficulte": "expert",
    })
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["justes"] == 1 and p["total"] == 1 and p["niveau"] == "ARCHITECTE DE LA VÉRITÉ"
    assert p["correction"] == [{"source_id": "polack-2020-nejm-pas-100", "attendue": "C", "choisie": "C", "juste": True}]
    assert p["conclusion"] == "Affirmation contredite"
    assert client.get(f"/api/parties/{p['id']}").json()["id"] == p["id"]
    assert [x["id"] for x in client.get("/api/parties").json()] == [p["id"]]
    assert base_de_test["parties"].count_documents({}) == 1


def test_partie_score_jamais_recopie_du_navigateur():
    """Un placement faux donne 0, quoi que le navigateur prétende par ailleurs."""
    p = client.post("/api/parties", json={
        "fiche_id": "vaccin-arnm", "affirmation_id": "vaccin-arnm-95",
        "placements": {"polack-2020-nejm-efficacite": "contredit"}, "justes": 1,
    }).json()
    assert p["justes"] == 0 and p["correction"][0]["attendue"] == "A"


def test_partie_refuse_des_sources_d_une_autre_affirmation():
    r = client.post("/api/parties", json={
        "fiche_id": "vaccin-arnm", "affirmation_id": "vaccin-arnm-95",
        "placements": {"polack-2020-nejm-pas-100": "soutient"},
    })
    assert r.status_code == 422 and r.json()["detail"]["code"] == "placements_invalides"
    assert client.post("/api/parties", json={"fiche_id": "inconnue", "affirmation_id": "x", "placements": {}}).status_code == 404
