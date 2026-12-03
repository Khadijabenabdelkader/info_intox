"""Accès au catalogue du musée, stocké dans MongoDB (collection « fiches »).

Toute la collection en dépend : les routes /fiches, la Carte des preuves, le
rattachement du Truth Scanner et le générateur de défis. Les fonctions publiques
(`toutes`, `par_id`, `affirmation`) gardent leur forme historique : les services qui
les appellent n'ont pas changé.

- Chaque lecture interroge la base : une fiche modifiée dans MongoDB est servie
  aussitôt, sans cache ni redémarrage.
- Les documents sont validés par les schémas Pydantic à chaque lecture : une fiche
  incohérente produit une erreur explicite (journalisée), jamais une donnée tronquée.
- Base inaccessible : l'erreur PyMongo remonte et devient une réponse 503 ; aucune
  copie locale n'est servie à la place.

`charger(chemin)` lit et valide un fichier JSON ; seul le script de migration
(scripts/migrer_fiches.py) l'utilise. L'application ne lit jamais data/fiches.json.
"""

import json
import logging
from pathlib import Path

from pydantic import ValidationError

from app.schemas.collection import AffirmationFiche, Catalogue, Fiche
from app.services.base_donnees import FICHES, base
from app.services.groq_service import ErreurAnalyse

log = logging.getLogger("time_vault.collection")

# Champs techniques ajoutés par la migration (ordre d'affichage, provenance) : jamais servis.
PROJECTION = {"_id": False, "_meta": False}
ORDRE = [("_meta.ordre", 1), ("id", 1)]


def _invalide(e: ValidationError, contexte: str) -> ErreurAnalyse:
    log.error("Catalogue MongoDB invalide (%s) : %s", contexte, str(e)[:800])
    return ErreurAnalyse(500, "catalogue_invalide", "Le catalogue du musée contient une fiche invalide : l’équipe doit la corriger.")


def toutes() -> list[Fiche]:
    docs = list(base()[FICHES].find({}, PROJECTION).sort(ORDRE))
    try:
        # Valide aussi l'unicité des identifiants de fiches, d'affirmations et de sources.
        return Catalogue.model_validate({"fiches": docs}).fiches
    except ValidationError as e:
        raise _invalide(e, "catalogue complet") from e


def par_id(fiche_id: str) -> Fiche | None:
    doc = base()[FICHES].find_one({"id": fiche_id}, PROJECTION)
    if doc is None:
        return None
    try:
        return Fiche.model_validate(doc)
    except ValidationError as e:
        raise _invalide(e, fiche_id) from e


def affirmation(affirmation_id: str) -> tuple[Fiche, AffirmationFiche] | None:
    """Retrouve une affirmation et sa fiche à partir de l'identifiant de l'affirmation."""
    doc = base()[FICHES].find_one({"affirmations.id": affirmation_id}, PROJECTION)
    if doc is None:
        return None
    try:
        fiche = Fiche.model_validate(doc)
    except ValidationError as e:
        raise _invalide(e, affirmation_id) from e
    return fiche, next(a for a in fiche.affirmations if a.id == affirmation_id)


def charger(chemin: Path) -> Catalogue:
    """Lit et valide un fichier de fiches (source de la migration uniquement)."""
    donnees = json.loads(chemin.read_text("utf-8"))
    if not isinstance(donnees, list):
        nature = "un objet { … }" if isinstance(donnees, dict) else type(donnees).__name__
        raise ValueError(
            f"{chemin.name} doit contenir une liste de fiches : [ {{ …fiche 1… }}, {{ …fiche 2… }} ]. "
            f"La racine du fichier est {nature} : placez chaque fiche dans la liste, séparées par des virgules."
        )
    return Catalogue.model_validate({"fiches": donnees})
