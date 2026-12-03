"""Intégration réelle avec MongoDB Atlas, dans une base TEMPORAIRE supprimée à la fin.

La base de production (MONGODB_DATABASE) n'est jamais écrite : ces tests créent une base
« <MONGODB_DATABASE>_tests_<aléa> », y migrent le vrai fiches.json, exercent l'API, puis la
suppriment. Ils sont ignorés si MONGODB_URI n'est pas définie.
"""

import uuid

import pytest
from fastapi.testclient import TestClient
from pymongo import MongoClient

from app.config import settings
from app.main import app
from app.schemas.analysis import AnalyseLlm
from app.services import base_donnees
from app.services.groq_service import get_service_groq
from app.services.migration import migrer

pytestmark = [
    pytest.mark.atlas,
    pytest.mark.skipif(not settings.mongodb_uri, reason="MONGODB_URI non définie : intégration Atlas ignorée"),
]


@pytest.fixture(scope="module")
def atlas():
    nom = f"{settings.mongodb_database}_tests_{uuid.uuid4().hex[:8]}"
    client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=15000, tz_aware=True)
    db = client[nom]
    yield db
    client.drop_database(nom)
    client.close()


def test_connexion(atlas):
    assert atlas.client.admin.command("ping")["ok"] == 1.0


def test_migration_et_lecture_sur_atlas(atlas):
    bilan = migrer(atlas, settings.data_dir / "fiches.json", simulation=False)
    assert not bilan.ecarts and len(bilan.verifiees) == bilan.fiches
    assert atlas["fiches"].index_information()["id_unique"]["unique"] is True
    base_donnees.utiliser(atlas)
    try:
        fiches = TestClient(app).get("/fiches").json()
        assert len(fiches) == bilan.fiches
        assert sum(len(f["affirmations"]) for f in fiches) == bilan.affirmations
        assert sum(len(f["sources"]) for f in fiches) == bilan.sources
    finally:
        base_donnees.utiliser(None)


def test_analyse_retrouvee_apres_redemarrage(atlas):
    """Une analyse archivée est relue par un NOUVEAU client MongoDB (redémarrage simulé)."""

    class FauxGroq:
        modele = "faux-modele"

        def analyser(self, titre, texte):
            return AnalyseLlm.model_validate({"resume": "Test.", "affirmations": [{"enonce": texte, "extrait": texte}]})

    base_donnees.utiliser(atlas)
    app.dependency_overrides[get_service_groq] = lambda: FauxGroq()
    texte = "Cette façade réduit la température de 8 °C dans toutes les classes."
    try:
        identifiant = TestClient(app).post("/api/analyze", json={"texte": texte, "fiche_id": "facade-respirante"}).json()["analyse_id"]
    finally:
        app.dependency_overrides.clear()
        base_donnees.utiliser(None)
    assert identifiant

    autre_client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=15000, tz_aware=True)
    try:
        base_donnees.utiliser(autre_client[atlas.name])
        lue = TestClient(app).get(f"/api/analyses/{identifiant}").json()
        assert lue["texte"] == texte and lue["references_catalogue"][0]["affirmation_id"] == "facade-respirante-8c"
        assert TestClient(app).delete(f"/api/analyses/{identifiant}").status_code == 204
    finally:
        base_donnees.utiliser(None)
        autre_client.close()
