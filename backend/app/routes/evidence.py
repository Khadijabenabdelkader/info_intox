from fastapi import APIRouter, HTTPException

from app.schemas.evidence import EvidenceMap, ResumeEvidence
from app.services import evidence_service

router = APIRouter(prefix="/api/evidence", tags=["Evidence Map"])


@router.get("", response_model=list[ResumeEvidence])
def liste():
    """Affirmations de référence disposant d'un dossier de sources."""
    return evidence_service.resumes()


@router.get("/{affirmation_id}", response_model=EvidenceMap)
def carte(affirmation_id: str):
    """Carte complète : sources vérifiées, évaluation des preuves, synthèse."""
    c = evidence_service.carte(affirmation_id)
    if c is None:
        raise HTTPException(404, "Aucun dossier de preuves pour cette affirmation.")
    return c
