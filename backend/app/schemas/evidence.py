"""Schémas de réponse de l'Evidence Map.

Les données (fiches, affirmations, sources) sont décrites dans app.schemas.collection ;
`Source` et `TypeSource` sont réexportés ici pour les modules qui les importaient.
"""

from typing import Literal

from pydantic import BaseModel

from app.schemas.collection import Source, TypeSource

__all__ = ["Source", "TypeSource"]

StatutPreuve = Literal["non_verifiee", "partiellement_etayee", "etayee", "contredite", "contestee"]


class Reperes(BaseModel):
    """Repères calculés depuis le texte de l'affirmation (règle du texte libre)."""

    nombres: list[str] = []
    mots: list[str] = []


class AffirmationReference(BaseModel):
    id: str
    fiche_id: str
    enonce: str
    reperes: Reperes = Reperes()
    preuve_attendue: list[str] = []


# --------------------------------------------------------------------------- évaluation


class CriterePreuve(BaseModel):
    cle: Literal["source", "methode", "portee"]
    libelle: str
    documente: bool
    source_id: str | None = None
    extrait: str | None = None
    explication: str


class EvaluationPreuves(BaseModel):
    score: int
    total: int
    libelle: str
    criteres: list[CriterePreuve]
    statut: StatutPreuve
    statut_libelle: str
    sources_directes: int
    sources_ecartees: int


class Repartition(BaseModel):
    support: int = 0
    contradiction: int = 0
    context: int = 0
    insufficient: int = 0


class Synthese(BaseModel):
    etabli: list[str]
    a_verifier: list[str]
    limites: list[str]


class EvidenceMap(BaseModel):
    affirmation: AffirmationReference
    sources: list[Source]
    repartition: Repartition
    evaluation: EvaluationPreuves
    synthese: Synthese
    consulte_le: str


class ResumeEvidence(BaseModel):
    id: str  # identifiant de la fiche
    fiche_id: str
    enonce: str
    repartition: Repartition
    statut: StatutPreuve
    statut_libelle: str
    libelle: str


class Rattachement(BaseModel):
    """Lien entre une affirmation extraite par le Truth Scanner et une affirmation de fiche."""

    affirmation_id: int
    reference_id: str  # identifiant de la fiche : /preuves/{reference_id}
    affirmation_reference_id: str
    raison: str
    statut: StatutPreuve
    statut_libelle: str
    libelle: str
    repartition: Repartition
