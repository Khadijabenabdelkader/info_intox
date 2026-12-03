"""Routes historiques du musée (mêmes adresses et mêmes réponses), servies depuis MongoDB."""

from fastapi import APIRouter, HTTPException

from app.config import settings
from app.schemas.collection import Demande, Fiche
from app.services import base_donnees, collection

router = APIRouter(tags=["musée"])


@router.get("/sante")
def sante() -> dict:
    base = base_donnees.etat()
    return {
        "ok": base["ok"],
        "ia": settings.ia_configuree and not settings.ia_desactivee,
        "modele": settings.groq_model,
        "repli_regles": settings.repli_regles,
        "base": base,
    }


@router.get("/fiches", response_model=list[Fiche])
def fiches():
    return collection.toutes()


@router.get("/fiches/{fiche_id}", response_model=Fiche)
def fiche(fiche_id: str):
    f = collection.par_id(fiche_id)
    if f is None:
        raise HTTPException(404, "Fiche introuvable")
    return f


@router.post("/analyser", deprecated=True)
def analyser(d: Demande):
    """Ancien point d'entrée (étape 0). L'analyse réelle est servie par POST /api/analyze."""
    texte = " ".join(d.texte.split())
    return {"texte": texte, "message": "Analyse disponible dans le Truth Scanner (POST /api/analyze)."}
