"""Configuration lue depuis l'environnement (et backend/.env en local).

Sur Render, les variables sont définies dans le tableau de bord : le fichier .env
n'existe pas et load_dotenv ne remplace jamais une variable déjà définie.
"""

import os
from dataclasses import dataclass, field
from pathlib import Path

import truststore
from dotenv import load_dotenv

# Vérifie les certificats TLS avec le magasin du système d'exploitation plutôt
# qu'avec le seul bundle certifi : indispensable derrière un antivirus ou un proxy
# qui inspecte HTTPS (ex. Avast sous Windows), sans effet sur Render.
truststore.inject_into_ssl()

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")


def _liste(valeur: str) -> list[str]:
    return [v.strip() for v in valeur.split(",") if v.strip()]


@dataclass(frozen=True)
class Settings:
    groq_api_key: str | None = field(default_factory=lambda: os.getenv("GROQ_API_KEY") or None)
    groq_model: str = field(default_factory=lambda: os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"))
    groq_timeout: float = field(default_factory=lambda: float(os.getenv("GROQ_TIMEOUT", "30")))
    origines_autorisees: list[str] = field(
        default_factory=lambda: _liste(
            os.getenv("ORIGINES_AUTORISEES", "http://localhost:5173,http://127.0.0.1:5173")
        )
    )
    data_dir: Path = BACKEND_DIR / "data"

    @property
    def ia_configuree(self) -> bool:
        return bool(self.groq_api_key)


settings = Settings()
