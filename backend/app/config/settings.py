"""Configuration lue depuis l'environnement (et backend/.env en local).

Sur Render, les variables sont définies dans le tableau de bord : le fichier .env
n'existe pas et load_dotenv ne remplace jamais une variable déjà définie.
"""

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

# Note : la vérification TLS par le magasin du système (truststore, utile derrière un
# antivirus qui inspecte HTTPS) est appliquée au seul client Groq (groq_service.py).
# Une injection globale (truststore.inject_into_ssl) remplace ssl.SSLContext pour tout le
# processus et fait boucler PyMongo à la création de sa connexion TLS (Python 3.13).

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")


def _liste(valeur: str) -> list[str]:
    return [v.strip() for v in valeur.split(",") if v.strip()]


@dataclass(frozen=True)
class Settings:
    groq_api_key: str | None = field(default_factory=lambda: os.getenv("GROQ_API_KEY") or None)
    groq_model: str = field(default_factory=lambda: os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"))
    groq_timeout: float = field(default_factory=lambda: float(os.getenv("GROQ_TIMEOUT", "30")))
    # Stabilité de l'extraction (moteur 4). Température 0 : le choix le plus probable à chaque mot.
    # Graine : Groq accepte le paramètre « seed » (échantillonnage reproductible « au mieux », sans
    # garantie) ; GROQ_SEED vide le retire. Ni l'un ni l'autre ne rend la génération strictement
    # déterministe : la stabilité réelle vient du cache des extractions validées ci-dessous.
    groq_temperature: float = field(default_factory=lambda: float(os.getenv("GROQ_TEMPERATURE", "0")))
    groq_seed: int | None = field(default_factory=lambda: int(os.getenv("GROQ_SEED", "2046")) if os.getenv("GROQ_SEED", "2046").strip() else None)
    # Cache des extractions validées (et des jugements du vérificateur), sur disque : même texte, même
    # titre, même modèle, mêmes consignes, même version du moteur → même extraction, même après un
    # redémarrage. EXTRACTIONS_CACHE=0 le désactive.
    extractions_cache: bool = field(default_factory=lambda: os.getenv("EXTRACTIONS_CACHE", "1") != "0")
    extractions_dir: Path = field(default_factory=lambda: Path(os.getenv("EXTRACTIONS_DIR") or BACKEND_DIR / "data" / "extractions"))
    # Générateur de variantes de L'Architecte de la vérité : modèle léger, délai court.
    groq_model_defis: str = field(default_factory=lambda: os.getenv("GROQ_MODEL_DEFIS", "openai/gpt-oss-20b"))
    groq_timeout_defis: float = field(default_factory=lambda: float(os.getenv("GROQ_TIMEOUT_DEFIS", "25")))
    defis_cache_duree: int = field(default_factory=lambda: int(os.getenv("DEFIS_CACHE_DUREE", "86400")))
    defis_cache_max: int = field(default_factory=lambda: int(os.getenv("DEFIS_CACHE_MAX", "6")))
    defis_limite_generations: int = field(default_factory=lambda: int(os.getenv("DEFIS_LIMITE_GENERATIONS", "6")))
    defis_fenetre_secondes: int = field(default_factory=lambda: int(os.getenv("DEFIS_FENETRE_SECONDES", "600")))
    defis_fragments_max: int = 8
    origines_autorisees: list[str] = field(
        default_factory=lambda: _liste(
            os.getenv("ORIGINES_AUTORISEES", "http://localhost:5173,http://127.0.0.1:5173")
        )
    )
    # Repli : si Groq échoue, le serveur analyse par les règles locales (le rapport l'indique)
    # au lieu de renvoyer une erreur. REPLI_REGLES=0 rétablit l'erreur.
    repli_regles: bool = field(default_factory=lambda: os.getenv("REPLI_REGLES", "1") != "0")
    # Coupe volontairement l'IA (démonstration du mode règles sans toucher à la clé).
    ia_desactivee: bool = field(default_factory=lambda: os.getenv("IA_DESACTIVEE", "0") == "1")
    # Confrontation aux sources : les DOI cités sont résolus auprès du registre Crossref
    # (requête publique, seul le DOI est transmis). VERIFICATION_DOI=0 coupe ces requêtes :
    # les références deviennent alors « non vérifiables », jamais fausses.
    verification_doi: bool = field(default_factory=lambda: os.getenv("VERIFICATION_DOI", "1") != "0")
    doi_timeout: float = field(default_factory=lambda: float(os.getenv("DOI_TIMEOUT", "8")))
    # Nouvelles tentatives par requête réseau (Crossref, doi.org, Europe PMC, éditeurs) en cas
    # d'erreur de connexion, de 429 ou de 5xx : nombre limité, attente courte et croissante.
    reseau_reessais: int = field(default_factory=lambda: int(os.getenv("RESEAU_REESSAIS", "2")))
    # Adresse de contact facultative transmise à Crossref (« polite pool ») : vide par défaut,
    # aucune donnée personnelle n'est envoyée si elle n'est pas configurée.
    crossref_mailto: str | None = field(default_factory=lambda: os.getenv("CROSSREF_MAILTO") or None)
    # Contenu des articles : résumé et texte intégral en accès libre (page de l'éditeur si elle
    # l'autorise, Europe PMC). VERIFICATION_CONTENU=0 se limite aux métadonnées Crossref.
    verification_contenu: bool = field(default_factory=lambda: os.getenv("VERIFICATION_CONTENU", "1") != "0")
    contenu_timeout: float = field(default_factory=lambda: float(os.getenv("CONTENU_TIMEOUT", "40")))
    # Durée de conservation en mémoire des notices et contenus consultés (secondes).
    cache_references_ttl: float = field(default_factory=lambda: float(os.getenv("CACHE_REFERENCES_TTL", "86400")))
    # MongoDB Atlas : source persistante du catalogue, des analyses et des parties.
    mongodb_uri: str | None = field(default_factory=lambda: os.getenv("MONGODB_URI") or None)
    mongodb_database: str = field(default_factory=lambda: os.getenv("MONGODB_DATABASE", "VeriFutur"))
    mongodb_timeout_ms: int = field(default_factory=lambda: int(os.getenv("MONGODB_TIMEOUT_MS", "8000")))
    # Dossier du fichier source de la migration (data/fiches.json) : jamais lu par l'application.
    data_dir: Path = BACKEND_DIR / "data"

    @property
    def ia_configuree(self) -> bool:
        return bool(self.groq_api_key)

    @property
    def base_configuree(self) -> bool:
        return bool(self.mongodb_uri)


settings = Settings()
