import time

from fastapi import APIRouter, Depends

from app.schemas.analysis import AnalyzeRequest, AnalyzeResponse
from app.services.analysis_service import construire_rapport
from app.services.groq_service import ServiceGroq, get_service_groq

router = APIRouter(prefix="/api", tags=["Truth Scanner"])


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze(demande: AnalyzeRequest, ia: ServiceGroq = Depends(get_service_groq)) -> AnalyzeResponse:
    """Analyse complète : extraction par Groq, vérification des extraits, score documentaire."""
    debut = time.perf_counter()
    brute = ia.analyser(demande.titre, demande.texte)
    duree_ms = round((time.perf_counter() - debut) * 1000)
    return construire_rapport(demande, brute, ia.modele, duree_ms)
