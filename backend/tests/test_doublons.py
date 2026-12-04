"""Analyses en double : une combinaison exacte (titre, texte) = une seule analyse archivée.

Base MongoDB de test (mongomock) et Groq simulé, qui compte ses appels.
"""

import threading
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas.analysis import AnalyseLlm, AnalyzeRequest
from app.services import archives_service
from app.services.groq_service import get_service_groq

client = TestClient(app)
TITRE = "Montres et sommeil"
TEXTE = "Selon un blogueur, les montres connectées doublent le sommeil profond de tous les adultes."


class FauxGroq:
    modele = "faux-modele"

    def __init__(self, pause: float = 0.0):
        self.appels = 0
        self.pause = pause
        self._garde = threading.Lock()

    def analyser(self, titre, texte):
        with self._garde:
            self.appels += 1
        time.sleep(self.pause)
        return AnalyseLlm.model_validate({"resume": f"Résumé n° {self.appels}.", "affirmations": [{"enonce": texte, "extrait": texte}]})


@pytest.fixture
def groq():
    faux = FauxGroq()
    app.dependency_overrides[get_service_groq] = lambda: faux
    yield faux
    app.dependency_overrides.clear()


def analyser(texte=TEXTE, titre=TITRE, route="/api/analyze", **extra):
    r = client.post(route, json={"titre": titre, "texte": texte, **extra})
    assert r.status_code == 200, r.text
    return r.json()


def nb(base_de_test):
    return base_de_test["analyses"].count_documents({})


def test_premiere_soumission_cree_une_analyse(groq, base_de_test):
    r = analyser()
    assert r["analyse_id"] and r["reutilise"] is False
    assert groq.appels == 1 and nb(base_de_test) == 1
    doc = base_de_test["analyses"].find_one({"id": r["analyse_id"]})
    assert doc["content_hash"] == archives_service.empreinte(TITRE, TEXTE)
    assert doc["rapport"]["reutilise"] is False


def test_meme_titre_meme_texte_reutilise_le_resultat(groq, base_de_test):
    premier = analyser()
    second = analyser()
    # Ni appel à l'IA, ni nouveau document : le même rapport, marqué comme réutilisé.
    assert groq.appels == 1 and nb(base_de_test) == 1
    assert second["reutilise"] is True and second["analyse_id"] == premier["analyse_id"]
    sans_marque = lambda r: {k: v for k, v in r.items() if k != "reutilise"}  # noqa: E731
    assert sans_marque(second) == sans_marque(premier)
    # Les deux routes partagent la même archive ; les Archives ne listent qu'une enquête.
    assert analyser(route="/api/analyses")["analyse_id"] == premier["analyse_id"] and nb(base_de_test) == 1
    assert client.get("/api/analyses").json()["total"] == 1


@pytest.mark.parametrize(
    "texte, titre",
    [
        (TEXTE.replace("doublent", "triplent"), TITRE),  # un seul mot du texte
        (TEXTE, "Montres et sommeil profond"),  # le titre seul
        (TEXTE, None),  # titre absent
        (TEXTE.replace(",", ";"), TITRE),  # la ponctuation
        (TEXTE.rstrip("."), TITRE),  # le point final
        (TEXTE.replace("Selon", "selon"), TITRE),  # une majuscule
        (TEXTE.replace("un blogueur", "un  blogueur"), TITRE),  # un espace de plus
        (TEXTE, "montres et sommeil"),  # la casse du titre
    ],
)
def test_toute_modification_donne_une_nouvelle_analyse(groq, base_de_test, texte, titre):
    premier = analyser()
    autre = analyser(texte, titre)
    assert autre["reutilise"] is False and autre["analyse_id"] != premier["analyse_id"]
    assert groq.appels == 2 and nb(base_de_test) == 2


def test_meme_texte_depuis_une_salle_du_musee_est_une_autre_analyse(groq, base_de_test):
    # La salle (fiche_id) change les preuves rattachées : ce n'est pas la même analyse.
    analyser()
    depuis_salle = analyser(fiche_id="facade-respirante")
    assert depuis_salle["reutilise"] is False and nb(base_de_test) == 2
    assert analyser(fiche_id="facade-respirante")["reutilise"] is True and nb(base_de_test) == 2


def test_deux_demandes_identiques_simultanees_un_seul_document(base_de_test):
    lent = FauxGroq(pause=0.3)
    app.dependency_overrides[get_service_groq] = lambda: lent
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            r1, r2 = pool.map(lambda _: analyser(), range(2))
    finally:
        app.dependency_overrides.clear()
    assert nb(base_de_test) == 1 and lent.appels == 1
    assert r1["analyse_id"] == r2["analyse_id"]
    assert sorted([r1["reutilise"], r2["reutilise"]]) == [False, True]


def test_index_unique_protege_entre_processus(groq, base_de_test):
    # Deux processus qui ont tous deux fait l'analyse : le second insert est refusé par
    # l'index unique, et le rapport déjà archivé est rendu à sa place.
    demande = AnalyzeRequest(titre=TITRE, texte=TEXTE)
    premier = analyser()
    rapport = archives_service.AnalyzeResponse.model_validate({**premier, "analyse_id": None})
    rendu = archives_service.enregistrer_analyse(demande, rapport)
    assert nb(base_de_test) == 1 and rendu.analyse_id == premier["analyse_id"] and rendu.reutilise is True


@pytest.mark.parametrize("ancienne", ["sans empreinte", "autre version du moteur"])
def test_analyse_d_une_ancienne_version_du_moteur_ni_reutilisee_ni_modifiee(groq, base_de_test, ancienne):
    premier = analyser()
    if ancienne == "sans empreinte":
        base_de_test["analyses"].update_one({"id": premier["analyse_id"]}, {"$unset": {"content_hash": ""}})
    else:
        base_de_test["analyses"].update_one({"id": premier["analyse_id"]},
                                            {"$set": {"content_hash": archives_service.empreinte(TITRE, TEXTE, version="1.0.0")}})
    avant = base_de_test["analyses"].find_one({"id": premier["analyse_id"]})
    second = analyser()
    assert second["reutilise"] is False and second["analyse_id"] != premier["analyse_id"]
    # Nouvelle analyse archivée ; l'extraction validée de l'IA, elle, est relue dans le cache des
    # extractions (même texte, même modèle, même version du moteur) : pas de second appel à l'IA.
    assert groq.appels == 1 and second["extraction_en_cache"] is True and nb(base_de_test) == 2
    assert base_de_test["analyses"].find_one({"id": premier["analyse_id"]}) == avant
    # La nouvelle analyse, elle, est réutilisée ensuite.
    assert analyser()["analyse_id"] == second["analyse_id"] and nb(base_de_test) == 2


def test_archive_consultable_et_non_marquee(groq, base_de_test):
    premier = analyser()
    analyser()
    archive = client.get(f"/api/analyses/{premier['analyse_id']}").json()
    assert archive["rapport"]["reutilise"] is False and archive["rapport"]["analyse_id"] == premier["analyse_id"]
