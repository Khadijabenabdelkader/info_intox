"""Schémas des archives : analyses du Truth Scanner et parties de L'Architecte de la vérité.

Ces documents vivent dans les collections MongoDB « analyses » et « parties ». Ils ne
deviennent jamais des fiches du catalogue scientifique.

Le site n'a pas encore de comptes : `proprietaire` vaut toujours null. Le champ prépare
une future authentification (filtrer les archives par visiteur) sans migration.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.analysis import AnalyzeResponse

OrigineAnalyse = Literal["musee", "libre"]
Zone = Literal["A", "B", "C"]


class ReferenceCatalogue(BaseModel):
    """Lien réel, établi par le serveur, entre une affirmation extraite et le catalogue."""

    affirmation_extraite_id: int
    enonce_extrait: str
    fiche_id: str
    affirmation_id: str
    statut: str
    # Sources du catalogue rattachées à cette affirmation au moment de l'analyse.
    sources: list[dict]


class ResumeAnalyse(BaseModel):
    """Entrée de la liste des Archives des enquêtes."""

    id: str
    cree_le: datetime
    titre: str | None
    extrait: str
    origine: OrigineAnalyse
    fiche_id: str | None
    nb_affirmations: int
    synthese: str
    references: int
    # Tirés du rapport enregistré (absents des enquêtes archivées avant leur ajout).
    fiabilite: int | None = None  # score documentaire, en %
    verdict: str | None = None  # catégorie de fiabilité, en clair
    mode: str | None = None  # « ia » ou « regles »
    nb_sources: int = 0  # sources identifiées dans le texte ou rattachées par le musée
    # Moteur 4 : « complete » ou « degradee » (absent des enquêtes plus anciennes) ; une tentative
    # dégradée refaite ensuite avec succès garde l'identifiant de l'analyse qui la remplace.
    etat: str | None = None
    remplacee_par: str | None = None


class AnalyseArchivee(ResumeAnalyse):
    texte: str
    modele: str
    proprietaire: str | None = None
    references_catalogue: list[ReferenceCatalogue]
    rapport: AnalyzeResponse


class ListeAnalyses(BaseModel):
    analyses: list[ResumeAnalyse]
    total: int


# ------------------------------------------------------------------ parties


class DemandePartie(BaseModel):
    """Ce que le jeu envoie : les placements. La correction est recalculée par le serveur."""

    fiche_id: str = Field(min_length=1, max_length=120)
    affirmation_id: str = Field(min_length=1, max_length=120)
    placements: dict[str, Literal["soutient", "insuffisant", "contredit"] | None]
    difficulte: Literal["debutant", "intermediaire", "expert", "classique"] = "classique"
    variante: dict | None = None


class LigneCorrection(BaseModel):
    source_id: str
    attendue: Zone
    choisie: Zone | None
    juste: bool


class PartieArchivee(BaseModel):
    id: str
    cree_le: datetime
    fiche_id: str
    affirmation_id: str
    source_ids: list[str]
    difficulte: str
    variante: dict | None
    placements: dict[str, str | None]
    correction: list[LigneCorrection]
    justes: int
    total: int
    niveau: str
    conclusion: str
    proprietaire: str | None = None
