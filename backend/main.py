# Point d'entrée historique : `uvicorn main:app` continue de fonctionner.
# L'application vit désormais dans app/ (routes, services, schémas, configuration).
from app.main import app
@app.get("/")
async def accueil():
    return {
        "message": "TIME VAULT 2046 API",
        "statut": "En ligne",
        "documentation": "/docs"
    }
__all__ = ["app"]
