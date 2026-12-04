"""Cache persistant des réponses VALIDÉES de l'IA (moteur 4) : la source réelle de la stabilité.

Même en température 0 avec une graine, un modèle hébergé n'est pas garanti déterministe. Pour
qu'un même texte donne la même analyse, le serveur conserve chaque réponse de l'IA qui a passé la
validation (JSON conforme au schéma) et la relit au lieu de rappeler l'IA.

Deux sortes d'entrées, un fichier JSON chacune (dossier EXTRACTIONS_DIR, ignoré par git) :
- « extraction »   : l'analyse du texte (affirmations, formulations…), pour une clé
  SHA-256 de (titre, texte, modèle, consignes, version du moteur) ;
- « verification » : le jugement du sens des affirmations face aux sources, pour une clé
  SHA-256 de (demandes, documents tels que transmis, modèle, consignes, version du moteur).
  Les documents font partie de la clé : si l'article consulté change (nouveau résumé, texte
  intégral devenu accessible), le jugement est refait — la stabilité ne masque pas une
  évolution réelle des sources.

Ce qui n'est jamais mis en cache : les erreurs (quota, panne, réponse invalide), les analyses par
règles locales (déjà déterministes), et rien n'est relu d'une autre version du moteur, d'un autre
modèle ou d'autres consignes : la clé change avec eux.

Supprimer un fichier du dossier ne perd aucune donnée archivée : l'IA sera simplement rappelée.
"""

import hashlib
import json
import logging
import os
import tempfile
from collections.abc import Callable
from pathlib import Path
from typing import Any, TypeVar

from pydantic import BaseModel, ValidationError

from app.config import settings
from app.config.methode import METHODE

log = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)

# Dossier remplaçable dans les tests (None : celui de la configuration).
_dossier: Path | None = None


def utiliser_dossier(dossier: Path | None) -> None:
    global _dossier
    _dossier = dossier


def dossier() -> Path:
    return _dossier or settings.extractions_dir


def actif() -> bool:
    return settings.extractions_cache


def empreinte_consignes(consignes: str) -> str:
    return hashlib.sha256(consignes.encode("utf-8")).hexdigest()[:16]


def cle(sorte: str, modele: str, consignes: str, contenu: Any) -> str:
    """Clé SHA-256 sans ambiguïté : sorte, version du moteur, modèle, consignes, contenu exact."""
    brut = json.dumps([sorte, METHODE["version"], modele, empreinte_consignes(consignes), contenu],
                      ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(brut.encode("utf-8")).hexdigest()


def _fichier(sorte: str, c: str) -> Path:
    return dossier() / f"{sorte}_{c}.json"


def lire(sorte: str, c: str, schema: type[T]) -> T | None:
    if not actif():
        return None
    f = _fichier(sorte, c)
    try:
        donnees = json.loads(f.read_text(encoding="utf-8"))
        if donnees.get("version_moteur") != METHODE["version"]:
            return None  # version incompatible : jamais relue
        return schema.model_validate(donnees["reponse"])
    except FileNotFoundError:
        return None
    except (OSError, ValueError, KeyError, ValidationError) as e:
        log.warning("Entrée de cache illisible (%s) : ignorée, l'IA sera rappelée.", type(e).__name__)
        return None


def ecrire(sorte: str, c: str, modele: str, reponse: BaseModel) -> None:
    """Écriture atomique (fichier temporaire puis renommage) : jamais de fichier à moitié écrit."""
    if not actif():
        return
    try:
        d = dossier()
        d.mkdir(parents=True, exist_ok=True)
        contenu = json.dumps({"version_moteur": METHODE["version"], "modele": modele, "sorte": sorte,
                              "reponse": reponse.model_dump(mode="json")}, ensure_ascii=False)
        fd, tmp = tempfile.mkstemp(dir=d, prefix=".tmp_", suffix=".json")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(contenu)
        os.replace(tmp, _fichier(sorte, c))
    except OSError as e:  # disque plein, droits : l'analyse continue, sans cache
        log.warning("Cache des extractions non écrit (%s).", type(e).__name__)


def avec_cache(sorte: str, modele: str, consignes: str, contenu: Any, schema: type[T], appel: Callable[[], T]) -> tuple[T, bool]:
    """(réponse, relue dans le cache ?). Seule une réponse validée (instance du schéma) est conservée."""
    c = cle(sorte, modele, consignes, contenu)
    deja = lire(sorte, c, schema)
    if deja is not None:
        return deja, True
    reponse = appel()
    ecrire(sorte, c, modele, reponse)
    return reponse, False
