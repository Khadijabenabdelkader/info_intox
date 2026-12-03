"""Schémas du générateur de défis de L'Architecte de la vérité.

Une variante est un habillage narratif et pédagogique d'une affirmation réelle du
catalogue. Elle ne contient aucune donnée scientifique propre : les sources, leurs
extraits et la classification attendue viennent toujours du catalogue (MongoDB, collection « fiches ») et du
moteur déterministe.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Difficulte = Literal["debutant", "intermediaire", "expert"]
Scenario = Literal[
    "enquete_scientifique",
    "mission_archives",
    "investigation_historique",
    "affirmation_controversee",
    "defi_expert",
    "enquete_chronometree",
]
Zone = Literal["A", "B", "C"]


class DemandeVariante(BaseModel):
    fiche_id: str = Field(min_length=1, max_length=120)
    affirmation_id: str = Field(min_length=1, max_length=120)
    difficulte: Difficulte
    # Scénario imposé, ou choisi par le serveur parmi ceux que le visiteur n'a pas encore vus.
    scenario: Scenario | None = None
    # Variantes déjà jouées dans cette session : le serveur en propose une autre.
    deja_vues: list[str] = Field(default_factory=list, max_length=60)


# ------------------------------------------------------------------ réponse brute de l'IA


class FragmentLlm(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source_id: str
    formulation: str = Field(min_length=10, max_length=600)
    indice: str = Field(max_length=350)


class VarianteLlm(BaseModel):
    """Ce que Groq doit produire — et rien d'autre (champs inconnus refusés)."""

    model_config = ConfigDict(extra="forbid")

    fiche_id: str
    affirmation_id: str
    titre: str = Field(min_length=4, max_length=140)
    contexte: str = Field(min_length=20, max_length=1100)
    question: str = Field(min_length=10, max_length=320)
    difficulte: Difficulte
    consigne: str = Field(min_length=10, max_length=500)
    indices: list[str] = Field(max_length=5)
    fragments: list[FragmentLlm] = Field(min_length=1)
    message_intro: str = Field(min_length=10, max_length=500)
    message_final: str = Field(min_length=10, max_length=600)
    limites_donnees: str = Field(max_length=500)


# ------------------------------------------------------------------ variante validée, servie au jeu


class FragmentVariante(BaseModel):
    source_id: str
    formulation: str
    indice: str


class VarianteDefi(BaseModel):
    id: str
    fiche_id: str
    affirmation_id: str
    scenario: Scenario
    scenario_libelle: str
    difficulte: Difficulte
    difficulte_libelle: str
    titre: str
    contexte: str
    question: str
    consigne: str
    indices: list[str]
    fragments: list[FragmentVariante]
    message_intro: str
    message_final: str
    limites_donnees: str
    # Identifiants des sources réellement utilisées (ordre de la fiche).
    source_ids: list[str]
    # Calculée par le moteur déterministe, jamais par l'IA : le jeu la recoupe avec la sienne.
    classification_attendue: dict[str, Zone]
    modele: str
    generee_le: str
    origine: Literal["generation", "cache"]
