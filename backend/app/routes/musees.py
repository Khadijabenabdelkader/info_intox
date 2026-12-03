"""Domaines du Musée et musées créés à partir d'une archive.

Les archives disponibles pour la création se lisent avec la route existante
GET /api/analyses (collection « analyses ») : elle n'est pas dupliquée ici.
"""

from fastapi import APIRouter, Query, Response

from app.schemas.musees import AjoutDomaine, DemandeDomaine, DemandeMusee, DomainePropose, DomaineResume, Musee, MuseeDetail
from app.services import musees_service

router = APIRouter(prefix="/api", tags=["Domaines et musées"])


@router.get("/domaines", response_model=list[DomaineResume])
def lister_domaines() -> list[DomaineResume]:
    """Domaines existants (MongoDB), avec le nombre de salles et de musées de chacun."""
    return musees_service.lister_domaines()


@router.get("/domaines/proposes", response_model=list[DomainePropose])
def domaines_proposes() -> list[DomainePropose]:
    """Liste prédéfinie des domaines qu'on peut ajouter, marqués « déjà présents » ou non."""
    return musees_service.domaines_proposes()


@router.post("/domaines", response_model=AjoutDomaine, status_code=201)
def ajouter_domaine(demande: DemandeDomaine, reponse: Response) -> AjoutDomaine:
    """Ajoute un domaine de la liste prédéfinie (201) ; s'il existe déjà, le renvoie sans doublon (200)."""
    ajout = musees_service.creer_domaine(demande)
    if not ajout.cree:
        reponse.status_code = 200
    return ajout


@router.get("/domaines/{domaine_id}/musees", response_model=list[Musee])
def musees_du_domaine(domaine_id: str) -> list[Musee]:
    return musees_service.lister_musees(domaine_id)


@router.get("/musees", response_model=list[Musee])
def lister_musees(domaine_id: str | None = Query(None, max_length=40)) -> list[Musee]:
    return musees_service.lister_musees(domaine_id)


@router.get("/musees/{identifiant}", response_model=MuseeDetail)
def lire_musee(identifiant: str) -> MuseeDetail:
    return musees_service.lire_musee(identifiant)


@router.post("/musees", response_model=Musee, status_code=201)
def creer_musee(demande: DemandeMusee) -> Musee:
    """Crée un musée à partir d'une archive existante, dans un domaine existant."""
    return musees_service.creer_musee(demande)
