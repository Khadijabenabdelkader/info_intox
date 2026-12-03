"""Base MongoDB de test, en mémoire (mongomock), remplie par la vraie migration.

Chaque test reçoit une base neuve contenant le vrai catalogue de data/fiches.json, inséré
par app.services.migration.migrer — le même code que scripts/migrer_fiches.py. Aucun test
de ce dossier n'écrit dans MongoDB Atlas, sauf test_mongodb_atlas.py (base temporaire).
"""

import mongomock
import pytest

from app.config import settings
from app.services import base_donnees
from app.services.migration import migrer
from app.services.migration_domaines import migrer_domaines


@pytest.fixture(autouse=True)
def base_de_test(request):
    if request.node.get_closest_marker("atlas"):
        yield None  # le test gère lui-même sa base temporaire sur Atlas
        return
    db = mongomock.MongoClient(tz_aware=True)["TimeVaultTests"]
    migrer(db, settings.data_dir / "fiches.json", simulation=False)
    migrer_domaines(db, simulation=False)  # collection « domaines » + domaine_id des fiches
    base_donnees.utiliser(db)
    yield db
    base_donnees.utiliser(None)


def pytest_configure(config):
    config.addinivalue_line("markers", "atlas: test d'intégration sur MongoDB Atlas (base temporaire)")
