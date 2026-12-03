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
