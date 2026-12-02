import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.routes import analysis, collection, evidence
from app.services.groq_service import ErreurAnalyse

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s : %(message)s")
log = logging.getLogger("time_vault.cors")

app = FastAPI(title="TIME VAULT 2046", version="1.0.0")

# Une seule configuration CORS. Les préflights OPTIONS sont traités par ce middleware :
# il répond 400 « Disallowed CORS origin » si l'origine n'est pas listée ci-dessous.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origines_autorisees,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["GET", "POST"],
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


app.include_router(collection.router)
app.include_router(analysis.router)
app.include_router(evidence.router)
