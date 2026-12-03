import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

from app.config import settings
from app.routes import analysis, archives, collection, defis, evidence, musees
from app.services import base_donnees
from app.services.groq_service import ErreurAnalyse

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s : %(message)s")
log = logging.getLogger("time_vault.cors")
log_base = logging.getLogger("time_vault.base")


@asynccontextmanager
async def cycle_de_vie(_: FastAPI):
    # Démarrage : index MongoDB (idempotent). Une base injoignable n'empêche pas le serveur
    # de démarrer : les routes concernées répondront 503, et /sante le signale.
    if settings.base_configuree:
        try:
            base_donnees.preparer_index()
            log_base.info("MongoDB prête (base %s).", settings.mongodb_database)
        except PyMongoError as e:
            log_base.error("MongoDB injoignable au démarrage (%s) : les données seront indisponibles.", type(e).__name__)
    else:
        log_base.error("MONGODB_URI manquante : le catalogue et les archives sont indisponibles.")
    yield
    base_donnees.fermer()


app = FastAPI(title="TIME VAULT 2046", version="1.0.0", lifespan=cycle_de_vie)

# Une seule configuration CORS. Les préflights OPTIONS sont traités par ce middleware :
# il répond 400 « Disallowed CORS origin » si l'origine n'est pas listée ci-dessous.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origines_autorisees,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)


# Ajouté après CORSMiddleware, ce middleware l'enveloppe : il voit ses refus et les
# explique dans les logs, au lieu d'un simple « 400 Bad Request ».
@app.middleware("http")
async def signaler_refus_cors(request: Request, call_next):
    reponse = await call_next(request)
    origine = request.headers.get("origin")
    if request.method == "OPTIONS" and origine and reponse.status_code == 400:
        log.warning(
            "Préflight CORS refusé pour %s depuis l'origine %s. Origines autorisées : %s "
            "(variable ORIGINES_AUTORISEES).",
            request.url.path, origine, ", ".join(settings.origines_autorisees),
        )
    return reponse


@app.exception_handler(ErreurAnalyse)
async def erreur_analyse(_: Request, e: ErreurAnalyse) -> JSONResponse:
    return JSONResponse(status_code=e.status, content={"detail": {"code": e.code, "message": e.message}})


@app.exception_handler(PyMongoError)
async def erreur_base(requete: Request, e: PyMongoError) -> JSONResponse:
    # Jamais de repli silencieux : l'erreur est journalisée (sans l'adresse de connexion)
    # et le visiteur reçoit un message clair.
    log_base.error("Erreur MongoDB sur %s %s : %s", requete.method, requete.url.path, type(e).__name__)
    return JSONResponse(
        status_code=503,
        content={"detail": {"code": "base_indisponible", "message": "La base de données du musée est momentanément inaccessible."}},
    )


app.include_router(collection.router)
app.include_router(analysis.router)
app.include_router(evidence.router)
app.include_router(defis.router)
app.include_router(archives.router)
app.include_router(musees.router)
