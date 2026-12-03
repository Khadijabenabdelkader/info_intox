"""Moteur de fiabilité (repris de la branche dev d'info_intox) : formule, règles locales,
repli de la route et archivage MongoDB quel que soit le mode.

Groq est simulé : ces tests vérifient le moteur et la route, pas l'IA.
"""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.config.methode import METHODE
from app.main import app
from app.routes.analysis import get_settings
from app.schemas.analysis import AnalyseLlm, AnalyzeRequest, Axe
from app.services import fiabilite, regles
from app.services.analysis_service import MODELE_REGLES, construire_rapport
from app.services.groq_service import ErreurAnalyse, get_service_groq

TEMOINS = json.loads((Path(__file__).parent / "data" / "textes_temoins.json").read_text(encoding="utf-8"))["textes"]

REPONSE_IA = {
    "resume": "Une façade a réduit la température.",
    "affirmations": [{
        "enonce": "La façade a réduit la température de 3 °C.",
        "extrait": "a réduit la température de 3 °C dans les 12 classes exposées au sud",
        "source": {"present": True, "extrait": "Selon le rapport 2041 de l'Agence régionale du climat"},
        "methode": {"present": True, "extrait": "mesurée par 40 capteurs entre juin et août"},
        "portee": {"present": True, "extrait": "dans les 12 classes exposées au sud"},
    }],
    "formulations": [{"extrait": "spectaculaire", "type": "sensationnalisme", "explication": "Emphase."}],
    "incoherences": [{"description": "Deux durées différentes.", "extraits": ["entre juin et août"]}],
}
TEXTE_IA = (
    "Selon le rapport 2041 de l’Agence régionale du climat, la façade du lycée Jean-Moulin "
    "a réduit la température de 3 °C dans les 12 classes exposées au sud, "
    "mesurée par 40 capteurs entre juin et août. Un résultat spectaculaire !"
)


def _rapport_regles(texte: str) -> dict:
    demande = AnalyzeRequest(texte=texte)
    return construire_rapport(demande, regles.analyser(demande.texte), MODELE_REGLES, 0, mode="regles").model_dump(mode="json")


def _rapport_ia(texte: str, reponse: dict) -> dict:
    demande = AnalyzeRequest(texte=texte)
    return construire_rapport(demande, AnalyseLlm.model_validate(reponse), "faux", 0).model_dump(mode="json")


def _axes(triplets: list[tuple[float, float, float]]) -> list[Axe]:
    noms = ["source", "methode", "portee", "ton", "pression", "coherence"]
    return [
        Axe(cle=noms[i], libelle=noms[i], question="", poids=p, alpha=a, beta=b, moyenne=a / (a + b), observations=[])
        for i, (a, b, p) in enumerate(triplets)
    ]


# --------------------------------------------------------------------------- formule


def test_six_axes_dont_les_poids_somment_a_un():
    assert [a["cle"] for a in METHODE["axes"]] == ["source", "methode", "portee", "ton", "pression", "coherence"]
    assert abs(sum(a["poids"] for a in METHODE["axes"]) - 1) < 1e-12


def test_formule_exemple_a_la_main():
    # Sans aucun indice : chaque axe vaut 1/2 (a priori Beta(1, 1)), donc le score aussi.
    f = fiabilite.combiner(_axes([(1, 1, 0.25), (1, 1, 0.2), (1, 1, 0.2), (1, 1, 0.15), (1, 1, 0.1), (1, 1, 0.1)]), "regles")
    assert f.score == 0.5 and f.pourcentage == 50 and f.categorie == "a_verifier"
    f = fiabilite.combiner(_axes([(2, 1, 0.25), (1, 2, 0.2), (3, 1, 0.2), (1, 6, 0.15), (1, 4, 0.1), (1, 1, 0.1)]), "regles")
    assert abs(f.score - (0.25 * 2 / 3 + 0.2 / 3 + 0.2 * 0.75 + 0.15 / 7 + 0.1 / 5 + 0.05)) < 1e-12
    assert f.pourcentage == 47


def test_arrondi_demi_vers_le_haut():
    assert fiabilite.arrondi_pourcent(0.125) == 13


def test_aucun_extrait_invente_dans_les_observations():
    rapports = [_rapport_regles(t) for t in TEMOINS] + [_rapport_ia(TEXTE_IA, REPONSE_IA)]
    for r in rapports:
        assert len(r["fiabilite"]["axes"]) == 6
        for axe in r["fiabilite"]["axes"]:
            for o in axe["observations"]:
                p = o["passage"]
                if p:
                    assert r["texte"][p["debut"]:p["fin"]] == p["texte"]


def test_ordre_des_temoins():
    """Contrôle de bon sens : le message viral est sous la dépêche sourcée."""
    scores = [_rapport_regles(t)["fiabilite"]["score"] for t in TEMOINS]
    assert scores[2] < scores[1] < scores[0]
    assert scores[3] < scores[4]


def test_coherence_non_evaluee_en_mode_regles():
    """Les règles ne détectent pas les contradictions : l'axe reste à l'a priori, avec une note."""
    coherence = next(a for a in _rapport_regles(TEMOINS[0])["fiabilite"]["axes"] if a["cle"] == "coherence")
    assert coherence["alpha"] == 1 and coherence["beta"] == 1 and coherence["observations"] == []
    assert "a priori" in coherence["note"]


# --------------------------------------------------------------------------- route et repli


class FauxGroq:
    modele = "faux-modele"

    def __init__(self, reponse: dict | None = None, erreur: ErreurAnalyse | None = None):
        self.reponse, self.erreur, self.appels = reponse, erreur, 0

    def analyser(self, titre, texte):
        self.appels += 1
        if self.erreur:
            raise self.erreur
        return AnalyseLlm.model_validate(self.reponse)


def _poster(ia: FauxGroq, corps: dict, config: Settings | None = None, route: str = "/api/analyze"):
    app.dependency_overrides[get_service_groq] = lambda: ia
    if config is not None:
        app.dependency_overrides[get_settings] = lambda: config
    try:
        return TestClient(app).post(route, json=corps)
    finally:
        app.dependency_overrides.clear()


def test_mode_ia_porte_la_fiabilite_et_est_archive(base_de_test):
    r = _poster(FauxGroq(REPONSE_IA), {"texte": TEXTE_IA})
    assert r.status_code == 200
    corps = r.json()
    assert corps["mode"] == "ia" and corps["repli"] is None and corps["fiabilite"]["mode"] == "ia"
    coherence = next(a for a in corps["fiabilite"]["axes"] if a["cle"] == "coherence")
    assert coherence["beta"] == 2  # l'incohérence signalée compte « contre »
    archive = base_de_test["analyses"].find_one({"id": corps["analyse_id"]})
    assert archive["rapport"]["fiabilite"] == corps["fiabilite"] and archive["rapport"]["mode"] == "ia"


def test_groq_indisponible_repli_sur_les_regles_archive_une_fois(base_de_test):
    ia = FauxGroq(erreur=ErreurAnalyse(503, "ia_non_configuree", "Clé manquante."))
    avant = base_de_test["analyses"].count_documents({})
    r = _poster(ia, {"texte": TEMOINS[3]})
    assert r.status_code == 200
    corps = r.json()
    assert corps["mode"] == "regles" and corps["modele"] == MODELE_REGLES
    assert corps["repli"] == {"code": "ia_non_configuree", "message": "Clé manquante."}
    assert corps["affirmations"] and corps["fiabilite"]["mode"] == "regles"
    assert base_de_test["analyses"].count_documents({}) == avant + 1
    archive = base_de_test["analyses"].find_one({"id": corps["analyse_id"]})
    assert archive["modele"] == MODELE_REGLES and archive["rapport"]["repli"]["code"] == "ia_non_configuree"


def test_repli_desactive_garde_l_erreur(base_de_test):
    ia = FauxGroq(erreur=ErreurAnalyse(503, "ia_non_configuree", "Clé manquante."))
    r = _poster(ia, {"texte": TEMOINS[3]}, Settings(repli_regles=False))
    assert r.status_code == 503 and r.json()["detail"]["code"] == "ia_non_configuree"
    assert base_de_test["analyses"].count_documents({}) == 0


def test_forcer_les_regles_n_appelle_pas_l_ia(base_de_test):
    for route in ("/api/analyze", "/api/analyses"):
        ia = FauxGroq(REPONSE_IA)
        corps = _poster(ia, {"texte": TEXTE_IA, "forcer_regles": True}, route=route).json()
        assert ia.appels == 0 and corps["mode"] == "regles" and corps["repli"]["code"] == "regles_demandees"
        assert corps["analyse_id"]


def test_methode_publiee():
    r = TestClient(app).get("/api/methode")
    assert r.status_code == 200 and r.json()["version"] == METHODE["version"]


def test_sante_annonce_le_repli():
    corps = TestClient(app).get("/sante").json()
    assert "repli_regles" in corps and "ia" in corps


def test_ancienne_archive_sans_fiabilite_reste_lisible(base_de_test):
    """Une enquête archivée avant l'ajout du moteur (sans mode ni fiabilité) se relit toujours."""
    corps = _poster(FauxGroq(REPONSE_IA), {"texte": TEXTE_IA}).json()
    base_de_test["analyses"].update_one(
        {"id": corps["analyse_id"]}, {"$unset": {"rapport.mode": "", "rapport.repli": "", "rapport.fiabilite": ""}}
    )
    lue = TestClient(app).get(f"/api/analyses/{corps['analyse_id']}")
    assert lue.status_code == 200
    rapport = lue.json()["rapport"]
    assert rapport["fiabilite"] is None and rapport["mode"] == "ia"
