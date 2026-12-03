from fastapi import APIRouter, Depends, Request

from app.schemas.defi import DemandeVariante, VarianteDefi
from app.services.defis_service import ServiceDefis, get_service_defis

router = APIRouter(prefix="/api/defis", tags=["L'Architecte de la vérité"])


@router.post("/variante", response_model=VarianteDefi)
def variante(demande: DemandeVariante, requete: Request, service: ServiceDefis = Depends(get_service_defis)) -> VarianteDefi:
    """Variante narrative validée d'une affirmation réelle (cache, puis génération par Groq).

    La classification attendue est calculée par le moteur déterministe ; en cas d'échec,
    le jeu propose le défi classique.
    """
    visiteur = requete.client.host if requete.client else "inconnu"
    return service.variante(demande, visiteur)
