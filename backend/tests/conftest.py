"""Base MongoDB de test, en mémoire (mongomock), remplie par la vraie migration.

Chaque test reçoit une base neuve contenant le vrai catalogue de data/fiches.json, inséré
par app.services.migration.migrer — le même code que scripts/migrer_fiches.py. Aucun test
de ce dossier n'écrit dans MongoDB Atlas, sauf test_mongodb_atlas.py (base temporaire).
"""

import json
from pathlib import Path

import mongomock
import pytest

from app.config import settings
from app.services import base_donnees, contenus, extractions, references, sources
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


@pytest.fixture(autouse=True)
def extractions_isolees(tmp_path, monkeypatch):
    """Cache des extractions de l'IA dans un dossier temporaire propre à chaque test (jamais
    dans backend/data/extractions), et aucune attente réelle entre deux tentatives réseau."""
    extractions.utiliser_dossier(tmp_path / "extractions")
    monkeypatch.setattr(references, "attendre", lambda s: None)
    yield tmp_path / "extractions"
    extractions.utiliser_dossier(None)


NOTICES = Path(__file__).parent / "data" / "crossref"


@pytest.fixture(autouse=True)
def registre_doi_hors_ligne(monkeypatch, request):
    """Aucun test (hors « reseau ») n'appelle le réseau : les DOI sont résolus par les notices
    Crossref réelles enregistrées dans tests/data/crossref (téléchargées telles quelles depuis
    api.crossref.org). Un DOI sans notice enregistrée se comporte comme un registre injoignable."""
    references.vider_cache()
    if request.node.get_closest_marker("reseau"):
        yield
        references.vider_cache()
        return

    def notice(doi, config=None):
        fichier = NOTICES / (doi.replace("/", "_") + ".json")
        if not fichier.exists():
            raise references.Inaccessible("hors ligne (test)")
        return json.loads(fichier.read_text(encoding="utf-8"))["message"]

    def existe(doi, config=None):
        raise references.Inaccessible("hors ligne (test)")

    # Recherches bibliographiques réelles (query.bibliographic), indexées par la requête exacte.
    recherches = {}
    for f in NOTICES.glob("recherche_*.json"):
        x = json.loads(f.read_text(encoding="utf-8"))
        recherches[x["requete"]] = x["reponse"]["message"]["items"]

    def recherche(requete, config=None):
        if requete not in recherches:
            raise references.Inaccessible("hors ligne (test)")
        return recherches[requete]

    monkeypatch.setattr(references, "telecharger_crossref", notice)
    monkeypatch.setattr(references, "doi_existe", existe)
    monkeypatch.setattr(sources, "chercher_crossref", recherche)
    sources.vider_cache()
    yield
    references.vider_cache()
    sources.vider_cache()


CONTENUS = Path(__file__).parent / "data" / "contenus"


@pytest.fixture(autouse=True)
def articles_hors_ligne(monkeypatch, request):
    """Contenu des articles hors ligne, à partir de réponses réelles enregistrées dans
    tests/data/contenus (Europe PMC, pages des éditeurs : voir LISEZMOI.txt). Ce qui n'a pas été
    enregistré se comporte comme une source injoignable. Les tests marqués « reseau » utilisent,
    eux, les vrais services."""
    if request.node.get_closest_marker("reseau"):
        yield
        return
    contenus.vider_cache()
    pages = json.loads((CONTENUS / "pages_editeurs.json").read_text(encoding="utf-8"))

    def page(url, config=None):
        if url not in pages:
            raise references.Inaccessible("hors ligne (test)")
        x = pages[url]
        return x["statut"], x["type"], x["corps"]

    def chercher(doi, config=None):
        f = CONTENUS / ("europepmc_" + doi.lower().replace("/", "_") + ".json")
        if not f.exists():
            raise references.Inaccessible("hors ligne (test)")
        for x in json.loads(f.read_text(encoding="utf-8"))["resultList"]["result"]:
            if (x.get("doi") or "").lower() == doi.lower():
                return x
        return None

    def integral(pmcid, config=None):
        f = CONTENUS / f"europepmc_{pmcid}.xml"
        if not f.exists():
            raise references.Inaccessible("hors ligne (test)")
        return f.read_text(encoding="utf-8")

    def identifiant(requete, config=None):
        # « EXT_ID:33301246 AND SRC:MED » → europepmc_id_MED_33301246.json ; « PMCID:PMC… » → europepmc_id_PMCID_PMC….json
        nom = requete.replace("EXT_ID:", "").replace(" AND SRC:MED", "")
        f = CONTENUS / (f"europepmc_id_MED_{nom}.json" if "SRC:MED" in requete else f"europepmc_id_{nom.replace(':', '_')}.json")
        if not f.exists():
            raise references.Inaccessible("hors ligne (test)")
        resultats = json.loads(f.read_text(encoding="utf-8"))["resultList"]["result"]
        return resultats[0] if resultats else None

    monkeypatch.setattr(sources, "chercher_identifiant_europepmc", identifiant)
    monkeypatch.setattr(contenus, "robots_autorise", lambda url, config=None: True)
    monkeypatch.setattr(contenus, "telecharger_page", page)
    monkeypatch.setattr(contenus, "chercher_europepmc", chercher)
    monkeypatch.setattr(contenus, "texte_integral_europepmc", integral)
    yield
    contenus.vider_cache()


def pytest_configure(config):
    config.addinivalue_line("markers", "atlas: test d'intégration sur MongoDB Atlas (base temporaire)")
    config.addinivalue_line("markers", "reseau: test d'intégration réel (Crossref, Europe PMC) ; lancé seulement avec VERIFUTUR_RESEAU=1")
