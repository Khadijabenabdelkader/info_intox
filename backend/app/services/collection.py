"""Unique chargeur de data/fiches.json, lu et validé une seule fois au démarrage.

Toute la collection en dépend : les routes /fiches, et l'Evidence Map qui retrouve
les sources d'une affirmation grâce à l'identifiant de sa fiche. Un fichier invalide
(source mal typée, extrait manquant, affirmation_id inconnu, identifiant en double…)
lève une erreur de validation : l'API refuse de démarrer.
"""

import json
from pathlib import Path

from app.config import settings
from app.schemas.collection import AffirmationFiche, Catalogue, Fiche


def charger(chemin: Path) -> Catalogue:
    return Catalogue.model_validate({"fiches": json.loads(chemin.read_text("utf-8"))})


CATALOGUE: Catalogue = charger(settings.data_dir / "fiches.json")


def toutes() -> list[Fiche]:
    return CATALOGUE.fiches


def par_id(fiche_id: str) -> Fiche | None:
    return next((f for f in CATALOGUE.fiches if f.id == fiche_id), None)


def affirmation(affirmation_id: str) -> tuple[Fiche, AffirmationFiche] | None:
    """Retrouve une affirmation et sa fiche à partir de l'identifiant de l'affirmation."""
    for f in CATALOGUE.fiches:
        for a in f.affirmations:
            if a.id == affirmation_id:
                return f, a
    return None
