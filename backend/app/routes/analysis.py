import logging
import time

from fastapi import APIRouter, Depends
from pymongo.errors import PyMongoError

from app.config import Settings, settings
from app.config.methode import METHODE
from app.schemas.analysis import AnalyseLlm, AnalyzeRequest, AnalyzeResponse, Repli
from app.services import archives_service, extractions, regles
from app.services.analysis_service import MODELE_REGLES, construire_rapport
from app.services.groq_service import CONSIGNES, CONSIGNES_VERIFICATION, ErreurAnalyse, ServiceGroq, get_service_groq
from app.services.verification import VerificationLlm

router = APIRouter(prefix="/api", tags=["Truth Scanner"])
log = logging.getLogger("time_vault.archives")


def get_settings() -> Settings:
    """Dépendance FastAPI (remplaçable dans les tests)."""
    return settings


def analyser(demande: AnalyzeRequest, ia: ServiceGroq, config: Settings) -> AnalyzeResponse:
    """Analyse par Groq ; si le visiteur le demande, ou si Groq échoue et que REPLI_REGLES
    est actif, analyse par les règles locales. Le rapport dit toujours quel mode l'a produit
    (mode « ia » ou « regles ») et, en mode règles, pourquoi (repli)."""
    debut = time.perf_counter()
    repli: Repli | None = None
    en_cache = False
    modele = getattr(ia, "modele", "ia")
    if demande.forcer_regles:
        repli = Repli(code="regles_demandees", message="Analyse par les règles locales, demandée par le visiteur.")
    else:
        try:
            # Extraction validée relue si ce titre et ce texte exacts ont déjà été extraits par ce
            # modèle, avec ces consignes et cette version du moteur (stabilité, même après redémarrage).
            brute, en_cache = extractions.avec_cache(
                "extraction", modele, CONSIGNES, {"titre": demande.titre, "texte": demande.texte}, AnalyseLlm,
                lambda: ia.analyser(demande.titre, demande.texte))
        except ErreurAnalyse as e:
            if not config.repli_regles:
                raise
            log.warning("IA indisponible (%s) : repli sur les règles locales.", e.code)
            repli = Repli(code=e.code, message=e.message)

    if repli is not None:
        brute = regles.analyser(demande.texte)
        duree_ms = round((time.perf_counter() - debut) * 1000)
        return construire_rapport(demande, brute, MODELE_REGLES, duree_ms, mode="regles", repli=repli)

    verifier = getattr(ia, "verifier", None)

    def verificateur(demandes: list[dict], documents: list[dict]) -> VerificationLlm:
        # Même demande, mêmes documents (tels que lus dans les sources) : même jugement. Si l'article
        # consulté change, les documents changent, et le jugement est refait.
        reponse, _ = extractions.avec_cache("verification", modele, CONSIGNES_VERIFICATION,
                                            {"demandes": demandes, "documents": documents}, VerificationLlm,
                                            lambda: verifier(demandes, documents))
        return reponse

    rapport = construire_rapport(demande, brute, modele, 0, verificateur=verificateur if verifier else None,
                                 extraction_en_cache=en_cache)
    return rapport.model_copy(update={"duree_ms": round((time.perf_counter() - debut) * 1000)})


def analyser_et_archiver(demande: AnalyzeRequest, ia: ServiceGroq, config: Settings = settings) -> AnalyzeResponse:
    """Analyse complète, puis archivage dans MongoDB (une seule fois par analyse, quel que soit le mode).

    Une combinaison exacte (titre, texte, salle) déjà archivée n'est pas réanalysée : le rapport
    enregistré est rendu tel quel (reutilise = True), sans appel à l'IA ni nouveau document.

    Si l'archivage échoue, l'analyse — déjà faite et payée en appel à l'IA — est tout de
    même rendue au visiteur, avec un message explicite : elle n'est simplement pas archivée.
    """
    with archives_service.verrou_analyse(archives_service.empreinte_demande(demande)):
        try:
            existante = archives_service.analyse_existante(demande)
        except PyMongoError as e:
            log.error("Recherche d'une analyse existante impossible (%s) : nouvelle analyse.", type(e).__name__)
            existante = None
        if existante is not None:
            return existante

        rapport = analyser(demande, ia, config)
        try:
            return archives_service.enregistrer_analyse(demande, rapport)
        except (PyMongoError, ErreurAnalyse) as e:
            log.error("Analyse non archivée (%s).", type(e).__name__)
            return rapport.model_copy(update={"archivage": "La base de données est inaccessible : cette enquête n’a pas pu être archivée."})


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze(
    demande: AnalyzeRequest,
    ia: ServiceGroq = Depends(get_service_groq),
    config: Settings = Depends(get_settings),
) -> AnalyzeResponse:
    """Analyse complète : extraction (Groq ou règles locales), vérification des extraits,
    score documentaire et fiabilité, archivage."""
    return analyser_et_archiver(demande, ia, config)


@router.get("/methode")
def methode() -> dict:
    """La configuration du moteur de fiabilité (axes, poids, seuils, règles), publiée telle quelle."""
    return METHODE
