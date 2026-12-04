"""Connexion centralisée à MongoDB Atlas (PyMongo).

Un seul client par processus, créé au premier besoin et fermé à l'arrêt du serveur
(lifespan de app/main.py). Tous les services passent par `base()`.

Aucune donnée de repli : si la base est inaccessible, les opérations lèvent une erreur
PyMongo, transformée par app/main.py en réponse 503 explicite et journalisée.
"""

import logging
import threading

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database

from app.config import settings
from app.services.groq_service import ErreurAnalyse

log = logging.getLogger("time_vault.base")

FICHES = "fiches"
ANALYSES = "analyses"
PARTIES = "parties"
DOMAINES = "domaines"
MUSEES = "musees"

_client: MongoClient | None = None
_base_de_test: Database | None = None
_verrou = threading.Lock()


def client() -> MongoClient:
    global _client
    if not settings.mongodb_uri:
        raise ErreurAnalyse(503, "base_non_configuree", "La base de données du musée n’est pas configurée (MONGODB_URI manquante côté serveur).")
    if _client is None:
        with _verrou:
            if _client is None:
                # Connexion paresseuse : aucun accès réseau tant qu'aucune requête n'est faite.
                _client = MongoClient(
                    settings.mongodb_uri,
                    serverSelectionTimeoutMS=settings.mongodb_timeout_ms,
                    connectTimeoutMS=settings.mongodb_timeout_ms,
                    appname="time-vault-2046",
                    tz_aware=True,
                )
    return _client


def base() -> Database:
    """Base de travail (MONGODB_DATABASE), ou la base injectée par les tests."""
    if _base_de_test is not None:
        return _base_de_test
    return client()[settings.mongodb_database]


def utiliser(db: Database | None) -> None:
    """Remplace la base (tests uniquement) ; None rétablit la base configurée."""
    global _base_de_test
    _base_de_test = db


def preparer_index(db: Database | None = None) -> None:
    """Index uniques et index de tri. Idempotent : sans effet s'ils existent déjà."""
    db = db if db is not None else base()
    db[FICHES].create_index([("id", ASCENDING)], unique=True, name="id_unique")
    db[ANALYSES].create_index([("id", ASCENDING)], unique=True, name="id_unique")
    db[ANALYSES].create_index([("cree_le", DESCENDING)], name="par_date")
    # Une seule analyse par combinaison exacte (titre, texte). « sparse » : les analyses
    # archivées avant l'empreinte (sans content_hash) ne sont ni modifiées ni concernées.
    db[ANALYSES].create_index([("content_hash", ASCENDING)], unique=True, sparse=True, name="empreinte_unique")
    db[PARTIES].create_index([("id", ASCENDING)], unique=True, name="id_unique")
    db[PARTIES].create_index([("cree_le", DESCENDING)], name="par_date")
    # Domaines et musées : un domaine contient plusieurs musées ; une archive peut servir à
    # plusieurs musées, mais une seule fois par domaine.
    db[DOMAINES].create_index([("id", ASCENDING)], unique=True, name="id_unique")
    db[FICHES].create_index([("domaine_id", ASCENDING)], name="par_domaine")
    db[MUSEES].create_index([("id", ASCENDING)], unique=True, name="id_unique")
    db[MUSEES].create_index([("archive_id", ASCENDING), ("domaine_id", ASCENDING)], unique=True, name="archive_domaine_unique")
    db[MUSEES].create_index([("domaine_id", ASCENDING), ("cree_le", DESCENDING)], name="par_domaine")


def etat() -> dict:
    """État de la base pour /sante (sans jamais exposer l'adresse de connexion)."""
    if not settings.base_configuree and _base_de_test is None:
        return {"ok": False, "message": "MONGODB_URI manquante"}
    try:
        db = base()
        db.command("ping")
        return {"ok": True, "base": db.name, "fiches": db[FICHES].estimated_document_count()}
    except Exception as e:  # l'état de santé ne doit jamais faire échouer la route
        log.error("Base MongoDB injoignable : %s", type(e).__name__)
        return {"ok": False, "message": "base injoignable"}


def fermer() -> None:
    global _client
    with _verrou:
        if _client is not None:
            _client.close()
            _client = None
