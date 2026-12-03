from fastapi import APIRouter, Depends, Query, Response

from app.config import Settings
from app.routes.analysis import analyser_et_archiver, get_settings
from app.schemas.analysis import AnalyzeRequest, AnalyzeResponse
from app.schemas.archives import AnalyseArchivee, DemandePartie, ListeAnalyses, PartieArchivee
from app.services import archives_service
from app.services.groq_service import ServiceGroq, get_service_groq

router = APIRouter(prefix="/api", tags=["Archives des enquêtes"])


@router.post("/analyses", response_model=AnalyzeResponse)
def creer_analyse(
    demande: AnalyzeRequest,
    ia: ServiceGroq = Depends(get_service_groq),
    config: Settings = Depends(get_settings),
) -> AnalyzeResponse:
    """Même traitement que POST /api/analyze : une analyse, archivée une seule fois."""
    return analyser_et_archiver(demande, ia, config)


@router.get("/analyses", response_model=ListeAnalyses)
def lister_analyses(limite: int = Query(50, ge=1, le=200), saut: int = Query(0, ge=0)) -> ListeAnalyses:
    return archives_service.lister_analyses(limite, saut)


@router.get("/analyses/{identifiant}", response_model=AnalyseArchivee)
def lire_analyse(identifiant: str) -> AnalyseArchivee:
    return archives_service.lire_analyse(identifiant)


@router.delete("/analyses/{identifiant}", status_code=204)
def supprimer_analyse(identifiant: str) -> Response:
    archives_service.supprimer_analyse(identifiant)
    return Response(status_code=204)


@router.post("/parties", response_model=PartieArchivee, status_code=201)
def enregistrer_partie(demande: DemandePartie) -> PartieArchivee:
    """Archive une partie ; la correction est recalculée par le moteur déterministe."""
    return archives_service.enregistrer_partie(demande)


@router.get("/parties", response_model=list[PartieArchivee])
def lister_parties(limite: int = Query(50, ge=1, le=200)) -> list[PartieArchivee]:
    return archives_service.lister_parties(limite)


@router.get("/parties/{identifiant}", response_model=PartieArchivee)
def lire_partie(identifiant: str) -> PartieArchivee:
    return archives_service.lire_partie(identifiant)
