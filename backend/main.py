# Point d'entrée historique : `uvicorn main:app` continue de fonctionner.
# L'application vit désormais dans app/ (routes, services, schémas, configuration).
from app.main import app

__all__ = ["app"]
