"""Schémas Pydantic du Truth Scanner.

Deux familles :
- les schémas *Llm* décrivent ce que Groq doit renvoyer (tolérants, valeurs par défaut) ;
- les schémas de réponse décrivent ce que l'API renvoie au navigateur, après
  vérification de chaque extrait dans le texte soumis.
"""

import unicodedata
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

TEXTE_MIN = 10
TEXTE_MAX = 6000
TITRE_MAX = 200

CleCritere = Literal["source", "methode", "portee"]
TypeFormulation = Literal["sensationnalisme", "generalisation"]


# --------------------------------------------------------------------------- requête


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    titre: str | None = Field(default=None, max_length=TITRE_MAX)
    texte: str = Field(min_length=TEXTE_MIN, max_length=TEXTE_MAX)
    fiche_id: str | None = Field(default=None, max_length=120)
    # Analyser par les seules règles locales, sans appeler l'IA (choix du visiteur).
    forcer_regles: bool = False

    @field_validator("titre")
    @classmethod
    def titre_vide_absent(cls, v: str | None) -> str | None:
        return v or None


# --------------------------------------------------------------------------- sortie de Groq


class IndiceLlm(BaseModel):
    """Élément de documentation repéré par le modèle, avec sa preuve textuelle."""

    present: bool = False
    extrait: str | None = None
    explication: str = ""
    # Rempli seulement par les règles locales (ex. source vague) ; ajouté à l'explication
    # quand l'élément n'est pas documenté.
    remarque: str = ""


class AffirmationLlm(BaseModel):
    enonce: str
    extrait: str
    source: IndiceLlm = IndiceLlm()
    methode: IndiceLlm = IndiceLlm()
    portee: IndiceLlm = IndiceLlm()


class EntitesLlm(BaseModel):
    dates: list[str] = []
    nombres: list[str] = []
    lieux: list[str] = []
    noms_propres: list[str] = []


class FormulationLlm(BaseModel):
    extrait: str
    type: TypeFormulation = "sensationnalisme"
    explication: str = ""

    @field_validator("type", mode="before")
    @classmethod
    def normaliser_type(cls, v: object) -> str:
        brut = unicodedata.normalize("NFKD", str(v)).encode("ascii", "ignore").decode().lower()
        return "generalisation" if "general" in brut else "sensationnalisme"


class IncoherenceLlm(BaseModel):
    description: str
    extraits: list[str] = []


class AVerifierLlm(BaseModel):
    element: str
    raison: str = ""


class AnalyseLlm(BaseModel):
    resume: str
    affirmations: list[AffirmationLlm] = []
    entites: EntitesLlm = EntitesLlm()
    formulations: list[FormulationLlm] = []
    incoherences: list[IncoherenceLlm] = []
    a_verifier: list[AVerifierLlm] = []

    @model_validator(mode="before")
    @classmethod
    def ignorer_le_bruit(cls, donnees: Any) -> Any:
        """Retire le bruit fréquent des LLM (entrées vides, null) sans toucher au contenu réel."""
        if not isinstance(donnees, dict):
            return donnees
        propre = dict(donnees)
        for cle in ("affirmations", "formulations", "incoherences", "a_verifier"):
            valeur = propre.get(cle)
            propre[cle] = [v for v in valeur if isinstance(v, dict)] if isinstance(valeur, list) else []
        for aff in propre["affirmations"]:
            for indice in ("source", "methode", "portee"):
                if not isinstance(aff.get(indice), dict):
                    aff.pop(indice, None)
        entites = propre.get("entites")
        if isinstance(entites, dict):
            propre["entites"] = {
                k: [str(x) for x in v if isinstance(x, (str, int, float)) and str(x).strip()]
                for k, v in entites.items()
                if isinstance(v, list)
            }
        else:
            propre.pop("entites", None)
        return propre


# --------------------------------------------------------------------------- réponse


class Passage(BaseModel):
    """Extrait retrouvé mot pour mot dans le texte soumis, avec sa position."""

    texte: str
    debut: int
    fin: int


class Critere(BaseModel):
    cle: CleCritere
    libelle: str
    question: str
    documente: bool
    passage: Passage | None = None
    explication: str
    non_verifie: bool = False  # le modèle l'a signalé, mais sans preuve retrouvée


class EvaluationDocumentaire(BaseModel):
    score: int
    total: int
    libelle: str
    criteres: list[Critere]
    manquants: list[str]


class Affirmation(BaseModel):
    id: int
    enonce: str
    passage: Passage
    evaluation: EvaluationDocumentaire


class Entite(BaseModel):
    valeur: str
    passage: Passage


class Entites(BaseModel):
    dates: list[Entite] = []
    nombres: list[Entite] = []
    lieux: list[Entite] = []
    noms_propres: list[Entite] = []


class Formulation(BaseModel):
    type: TypeFormulation
    passage: Passage
    explication: str


class Incoherence(BaseModel):
    description: str
    passages: list[Passage] = []


class AVerifier(BaseModel):
    element: str
    raison: str


class Synthese(BaseModel):
    affirmations: int
    elements_documentes: int
    elements_possibles: int
    libelle: str


class Controle(BaseModel):
    """Traçabilité des vérifications faites côté serveur."""

    extraits_rejetes: int
    details: list[str] = []


ModeAnalyse = Literal["ia", "regles"]
CleAxe = Literal["source", "methode", "portee", "ton", "pression", "coherence"]


class Observation(BaseModel):
    """Un indice qui met à jour un axe : « pour » (α + 1) ou « contre » (β + 1)."""

    sens: Literal["pour", "contre"]
    passage: Passage | None = None  # toujours retrouvé mot pour mot, ou absent
    explication: str
    origine: ModeAnalyse


class Axe(BaseModel):
    cle: CleAxe
    libelle: str
    question: str
    poids: float
    alpha: float
    beta: float
    moyenne: float
    observations: list[Observation]
    note: str | None = None


class Fiabilite(BaseModel):
    """Fiabilité documentaire : moyenne pondérée de six lois Beta (app/services/fiabilite.py)."""

    version: str
    mode: ModeAnalyse
    axes: list[Axe]
    score: float
    pourcentage: int
    categorie: Literal["bien_documente", "a_verifier", "peu_documente"]
    categorie_libelle: str
    avertissement: str


class Repli(BaseModel):
    """Pourquoi l'analyse a été faite par les règles locales plutôt que par l'IA."""

    code: str
    message: str


class AnalyzeResponse(BaseModel):
    titre: str | None
    texte: str
    resume: str
    affirmations: list[Affirmation]
    entites: Entites
    formulations: list[Formulation]
    incoherences: list[Incoherence]
    a_verifier: list[AVerifier]
    synthese: Synthese
    controle: Controle
    # Evidence Map : affirmations extraites reliées à un dossier de sources vérifiées.
    preuves: list["Rattachement"] = []
    modele: str
    duree_ms: int
    avertissement: str
    # Mode réellement utilisé (« ia » ou « regles »), raison du repli éventuel, et fiabilité
    # documentaire. Facultatifs : les enquêtes archivées avant leur ajout restent lisibles.
    mode: ModeAnalyse = "ia"
    repli: Repli | None = None
    fiabilite: Fiabilite | None = None
    # Archives des enquêtes (MongoDB) : identifiant de l'analyse archivée, ou message si
    # l'archivage a échoué (l'analyse reste alors affichée, mais n'est pas conservée).
    analyse_id: str | None = None
    archivage: str | None = None


from app.schemas.evidence import Rattachement  # noqa: E402

AnalyzeResponse.model_rebuild()
