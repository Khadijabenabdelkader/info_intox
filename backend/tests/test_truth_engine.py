"""Tests du Truth Scanner sans appel réseau : Groq est remplacé par une réponse fixe."""

from fastapi.testclient import TestClient

from app.main import app
from app.schemas.analysis import AnalyseLlm
from app.services.claim_extractor import localiser
from app.services.groq_service import get_service_groq
from app.services.math_engine import generalisation

PROMESSE = "Cette façade réduit la température de 8 °C dans toutes les classes."
DOCUMENTE = (
    "Selon le rapport 2041 de l’Agence régionale du climat, la façade du lycée Jean-Moulin "
    "a réduit la température de 3 °C dans les 12 classes exposées au sud, "
    "mesurée par 40 capteurs entre juin et août."
)


class FauxGroq:
    modele = "faux-modele"

    def __init__(self, reponse: dict):
        self.reponse = reponse

    def analyser(self, titre, texte):
        return AnalyseLlm.model_validate(self.reponse)


def analyser(texte: str, reponse: dict) -> dict:
    app.dependency_overrides[get_service_groq] = lambda: FauxGroq(reponse)
    try:
        r = TestClient(app).post("/api/analyze", json={"texte": texte})
        assert r.status_code == 200, r.text
        return r.json()
    finally:
        app.dependency_overrides.clear()


def test_localiser_tolere_la_typographie_mais_pas_la_reformulation():
    assert localiser("8 °C dans toutes les classes", PROMESSE).texte == "8 °C dans toutes les classes"
    assert localiser("« Cette façade réduit »", PROMESSE).debut == 0
    assert localiser("Cette façade diminue la température", PROMESSE) is None


def test_generalisation():
    assert generalisation("dans toutes les classes") == "toutes"
    assert generalisation("dans les 12 classes exposées au sud") is None


def test_promesse_non_documentee_vaut_zero_sur_trois():
    rapport = analyser(PROMESSE, {
        "resume": "Une façade réduirait la température.",
        "affirmations": [{
            "enonce": "La façade réduit la température de 8 °C.",
            "extrait": "Cette façade réduit la température de 8 °C dans toutes les classes",
            "portee": {"present": True, "extrait": "dans toutes les classes"},
        }],
        "entites": {"nombres": ["8 °C"]},
        "formulations": [{"extrait": "toutes les classes", "type": "généralisation"}],
    })
    evaluation = rapport["affirmations"][0]["evaluation"]
    assert evaluation["libelle"] == "0/3 éléments documentés"
    assert evaluation["manquants"] == ["Source identifiable", "Méthode expliquée", "Portée précisée"]
    portee = evaluation["criteres"][2]
    assert "toutes" in portee["explication"]
    assert rapport["formulations"][0]["type"] == "generalisation"
    assert rapport["entites"]["nombres"][0]["valeur"] == "8 °C"


def test_affirmation_documentee_et_extraits_inventes_rejetes():
    rapport = analyser(DOCUMENTE, {
        "resume": "Une façade a réduit la température de 3 °C.",
        "affirmations": [
            {
                "enonce": "La façade a réduit la température de 3 °C.",
                "extrait": "a réduit la température de 3 °C dans les 12 classes exposées au sud",
                "source": {"present": True, "extrait": "Selon le rapport 2041 de l'Agence régionale du climat"},
                "methode": {"present": True, "extrait": "mesurée par 40 capteurs entre juin et août"},
                "portee": {"present": True, "extrait": "dans les 12 classes exposées au sud"},
            },
            {"enonce": "Inventée", "extrait": "une phrase qui n'existe pas"},
        ],
        "entites": {"lieux": ["Mars"]},
        "a_verifier": [{"element": "Le rapport 2041", "raison": "Le consulter."}],
    })
    assert len(rapport["affirmations"]) == 1
    assert rapport["affirmations"][0]["evaluation"]["libelle"] == "3/3 éléments documentés"
    assert rapport["controle"]["extraits_rejetes"] == 2  # affirmation inventée + lieu « Mars »
    assert rapport["synthese"]["libelle"] == "3/3 éléments documentés sur 1 affirmation"
    assert "pas la probabilité" in rapport["avertissement"]


def test_source_citee_mais_introuvable_n_est_pas_comptee():
    rapport = analyser(PROMESSE, {
        "resume": "…",
        "affirmations": [{
            "enonce": "La façade réduit la température.",
            "extrait": "Cette façade réduit la température",
            "source": {"present": True, "extrait": "Étude du MIT 2040"},
        }],
    })
    source = rapport["affirmations"][0]["evaluation"]["criteres"][0]
    assert source["documente"] is False and source["non_verifie"] is True


def test_validation_texte_trop_court_et_routes_historiques():
    client = TestClient(app)
    assert client.post("/api/analyze", json={"texte": "  court "}).status_code == 422
    assert client.post("/api/analyze", json={"texte": "x" * 6001}).status_code == 422
    assert client.get("/fiches").json()[0]["id"] == "facade-respirante"
    assert client.get("/fiches/inconnue").status_code == 404
    assert client.get("/sante").json()["ok"] is True
