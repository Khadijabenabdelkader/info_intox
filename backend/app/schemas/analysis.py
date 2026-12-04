"""Schémas Pydantic du Truth Scanner.

Deux familles :
- les schémas *Llm* décrivent ce que Groq doit renvoyer (tolérants, valeurs par défaut) ;
- les schémas de réponse décrivent ce que l'API renvoie au navigateur, après
  vérification de chaque extrait dans le texte soumis.
"""

import re
import unicodedata
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

TEXTE_MIN = 10
TEXTE_MAX = 6000
TITRE_MAX = 200

CleCritere = Literal["source", "methode", "portee"]
TypeFormulation = Literal["sensationnalisme", "generalisation"]
# Nature d'une affirmation atomique (ce qu'elle avance) : sert à choisir les contrôles.
# reference/identite : la publication et ses auteurs ; date : chronologie ; nombre : valeur chiffrée ;
# lieu, methode, fait : faits vérifiables ; resultat : résultat scientifique ; interpretation : lecture
# d'un résultat ; extrapolation : conclusion qui va au-delà de ce qui a été observé ; opinion : jugement
# de valeur, qui ne se vérifie pas par une source.
TypeAffirmation = Literal["reference", "date", "nombre", "identite", "lieu", "methode", "resultat", "fait",
                          "interpretation", "extrapolation", "opinion"]
TYPES_AFFIRMATION: tuple[str, ...] = ("reference", "date", "nombre", "identite", "lieu", "methode", "resultat", "fait",
                                      "interpretation", "extrapolation", "opinion")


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
    type: TypeAffirmation = "fait"
    # Mots-clés anglais du fait, pour retrouver les passages pertinents d'un article en anglais.
    termes: list[str] = []
    source: IndiceLlm = IndiceLlm()
    methode: IndiceLlm = IndiceLlm()
    portee: IndiceLlm = IndiceLlm()

    @field_validator("type", mode="before")
    @classmethod
    def normaliser_type_affirmation(cls, v: object) -> str:
        brut = unicodedata.normalize("NFKD", str(v or "")).encode("ascii", "ignore").decode().lower().strip()
        return brut if brut in TYPES_AFFIRMATION else "fait"

    @field_validator("termes", mode="before")
    @classmethod
    def normaliser_termes(cls, v: object) -> list[str]:
        if isinstance(v, str):
            v = re.split(r"[,;]", v)
        return [str(x).strip()[:60] for x in v if str(x).strip()][:8] if isinstance(v, list) else []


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
    # Sans effet sur le score (ni pour ni contre) : élément sans objet pour cette affirmation, ou
    # source citée qui n'a rien établi sur elle (un DOI valide sans rapport n'apporte aucun point).
    neutre: bool = False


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
    # Facultatifs : les enquêtes archivées avant la confrontation aux sources restent lisibles.
    type: TypeAffirmation = "fait"
    verification: "VerificationAffirmation | None" = None
    termes: list[str] = []  # mots-clés anglais proposés par l'IA pour chercher dans l'article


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
CleAxe = Literal["source", "methode", "portee", "ton", "pression", "coherence", "references", "preuves"]


class Observation(BaseModel):
    """Un indice qui met à jour un axe : « pour » (α + poids) ou « contre » (β + poids)."""

    sens: Literal["pour", "contre"]
    passage: Passage | None = None  # toujours retrouvé mot pour mot, ou absent
    explication: str
    origine: ModeAnalyse
    # 1 par défaut ; l'axe « preuves » compte ½ pour une confirmation partielle et 2 pour
    # une valeur (date, chiffre) contredite.
    poids: float = 1.0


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


class Incertitude(BaseModel):
    """Fourchette du score (niveau de confiance de methode.json), bornée par les plafonds appliqués."""

    niveau: float
    ecart_type: float
    bas: float
    haut: float
    bas_pourcentage: int
    haut_pourcentage: int
    explication: str


class Fiabilite(BaseModel):
    """Fiabilité documentaire : moyenne pondérée de lois Beta (app/services/fiabilite.py)."""

    version: str
    mode: ModeAnalyse
    axes: list[Axe]
    score: float
    pourcentage: int
    categorie: Literal["bien_documente", "a_verifier", "peu_documente"]
    categorie_libelle: str
    avertissement: str
    # Plafond appliqué quand une affirmation est contredite par une source (sinon None),
    # et principales raisons du score, en phrases simples.
    plafond: float | None = None
    # Minimum garanti (50 %) quand une source réelle confirme le contenu ; None s'il n'a pas relevé le score.
    plancher: float | None = None
    raisons: list[str] = []
    # Ce que la vérification a réellement établi, séparé par nature (moteur 3) ; absent des anciennes analyses.
    decomposition: "Decomposition | None" = None
    # Fourchette d'incertitude calculée par le serveur (moteur 4) ; absente des anciennes analyses.
    incertitude: Incertitude | None = None


class PlafondApplique(BaseModel):
    valeur: float
    motif: str


class Decomposition(BaseModel):
    """Résultats structurés de la vérification sur lesquels le score s'appuie."""

    references_confirmees: int = 0  # éléments bibliographiques (DOI, année, revue, auteurs, titre…)
    references_contredites: int = 0
    references_non_verifiees: int = 0
    scientifiques: int = 0  # affirmations sur le contenu (résultats, valeurs, méthode, lieu…)
    scientifiques_confirmees: int = 0
    scientifiques_partielles: int = 0
    scientifiques_contredites: int = 0
    scientifiques_non_verifiees: int = 0
    couverture: float | None = None  # part des affirmations scientifiques confrontées avec un résultat
    centrales_non_verifiees: int = 0
    plafonds: list[PlafondApplique] = []
    # Minimum garanti par une source qui confirme le contenu : condition et effet (moteur 3.1).
    plancher: "Plancher | None" = None


class Plancher(BaseModel):
    valeur: float
    remplie: bool  # une source réelle confirme au moins une affirmation scientifique, sans contradiction majeure
    applique: bool  # le score brut était plus bas et a été relevé
    motif: str


# --------------------------------------------------------------------------- confrontation aux sources

StatutVerification = Literal["confirmee", "partiellement_confirmee", "contredite", "non_verifiable", "source_insuffisante"]
AspectVerifie = Literal[
    "doi", "annee_publication", "revue", "volume", "numero", "article", "auteurs", "titre",
    "periode", "date", "pourcentage", "temperature", "duree", "quantite", "nombre", "contenu", "statut_publication",
]


class PreuveCitee(BaseModel):
    """Passage d'une source consultée, recopié tel quel, qui fonde un contrôle."""

    source_id: str  # « doi:10.… » ou « catalogue:<id de source> »
    reference: str  # libellé lisible de la source
    url: str | None = None
    champ: str | None = None  # ex. « Date de publication (Crossref) », « Résumé de l’article »
    extrait: str | None = None  # mot pour mot dans la source
    # Provenance du passage : crossref (notice ou résumé déposé), editeur (page officielle),
    # europepmc (dépôt Europe PMC), musee (dossier du musée). None dans les anciennes analyses.
    origine: Literal["crossref", "editeur", "europepmc", "musee"] | None = None


class PointVerifie(BaseModel):
    """Un élément précis d'une affirmation (une valeur, une date, un nom…) confronté aux sources."""

    aspect: AspectVerifie
    libelle: str
    valeur_texte: str | None = None
    passage: Passage | None = None  # la valeur dans le texte soumis
    valeur_source: str | None = None  # la valeur dans la source, jamais devinée
    statut: StatutVerification
    explication: str
    preuve: PreuveCitee | None = None
    origine: ModeAnalyse  # « regles » : contrôle déterministe du serveur ; « ia » : jugement du modèle, vérifié


class VerificationAffirmation(BaseModel):
    type: TypeAffirmation
    statut: StatutVerification
    statut_libelle: str
    points: list[PointVerifie] = []
    justification: str
    sources: list[str] = []  # identifiants des sources consultées pour cette affirmation
    # Moteur 3 : la référence bibliographique et le contenu scientifique sont jugés séparément.
    # « non_factuelle » : opinion, qui ne se confronte pas à une source (moteur 4).
    portee: Literal["bibliographique", "scientifique", "mixte", "non_factuelle"] | None = None
    statut_bibliographique: StatutVerification | None = None
    statut_scientifique: StatutVerification | None = None
    centrale: bool = False  # résultat ou valeur chiffrée : le cœur scientifique du texte


class ReferenceBiblio(BaseModel):
    """Référence bibliographique citée dans le texte (DOI) et ce que le registre en dit."""

    doi: str
    passage: Passage
    statut: Literal["resolue", "introuvable", "inaccessible", "invalide", "non_identifiee"]
    origine: Literal["crossref", "catalogue"] | None = None
    # Comment la source a été repérée dans le texte : DOI écrit, adresse d'un article,
    # ou référence bibliographique sans DOI (auteurs, revue, année, titre) retrouvée chez Crossref.
    detection: Literal["doi", "adresse", "reference"] = "doi"
    cite_comme: str | None = None  # ce que le texte écrit (adresse, référence), si ce n'est pas le DOI
    identification: str | None = None  # comment la publication a été identifiée (ou pourquoi elle ne l'a pas été)
    message: str
    titre: str | None = None
    revue: str | None = None
    volume: str | None = None
    numero: str | None = None
    article: str | None = None
    date_publication: str | None = None
    annee_publication: int | None = None
    # En ligne, papier… : toutes ces années sont des années de publication valables.
    annees_publication: list[int] = []
    auteurs: list[str] = []
    resume: str | None = None
    # Citations exactes du même article relevées par le musée (même DOI).
    extraits: list[str] = []
    url: str | None = None
    # Métadonnées Crossref complémentaires (absentes des anciennes analyses : jamais tenues pour fausses).
    editeur: str | None = None
    date_en_ligne: str | None = None
    date_papier: str | None = None
    url_article: str | None = None  # page officielle de l'article chez l'éditeur
    type_document: str | None = None
    licence: str | None = None
    mises_a_jour: list["MiseAJour"] = []  # corrections, rétractations, avis (Crossref)
    retractee: bool = False
    contenus: list["ContenuConsulte"] = []  # où le contenu de l'article a été cherché, et avec quel résultat
    # Moteur 4 : le registre n'a pas répondu (panne passagère) — à retenter, jamais tenu pour faux.
    transitoire: bool = False
    # Moteur 4 : l'article consulté a-t-il établi (confirmé ou contredit) au moins une affirmation sur
    # le contenu ? None : non évalué (anciennes analyses, référence non consultée).
    pertinente: bool | None = None


class AffirmationSource(BaseModel):
    affirmation_id: int
    enonce: str
    portee: str | None = None  # bibliographique | scientifique | mixte
    statut: StatutVerification  # statut de ce que la source établit pour cette affirmation
    preuves: list[str] = []  # passages exacts de la source
    contradictions: list[str] = []


class SourceIdentifiee(BaseModel):
    """Une source repérée dans le texte (ou rattachée par le musée) et ce qu'elle a permis d'établir."""

    id: str  # doi:… | catalogue:… | adresse:…
    type: Literal["doi", "adresse", "reference", "musee"]
    type_libelle: str
    libelle: str
    identifiant: str | None = None  # DOI, adresse ou référence telle qu'écrite
    url: str | None = None
    statut: str  # resolue, introuvable, inaccessible, invalide, non_identifiee, musee
    message: str = ""
    affirmations: list[AffirmationSource] = []
    confirmees: int = 0  # affirmations scientifiques confirmées par cette source
    contredites: int = 0  # affirmations (toutes natures) contredites par cette source
    pertinente: bool = False  # confirme ou contredit au moins une affirmation scientifique
    bilan: str = ""


class MiseAJour(BaseModel):
    type: str  # retraction, correction, expression_of_concern…
    libelle: str
    doi: str | None = None
    date: str | None = None
    source: str | None = None


class ContenuConsulte(BaseModel):
    """Une tentative de lecture du contenu de l'article (résumé ou texte intégral)."""

    origine: Literal["crossref", "editeur", "europepmc"]
    nature: Literal["resume", "texte_integral"]
    statut: Literal["consulte", "absent", "inaccessible"]
    libelle: str
    url: str | None = None
    message: str
    caracteres: int = 0  # taille du texte réellement lu
    passages_retenus: int = 0  # phrases utilisées comme preuves candidates
    transitoire: bool = False  # échec réseau passager : à retenter (moteur 4)


class SyntheseVerification(BaseModel):
    confirmees: int = 0
    partielles: int = 0
    contredites: int = 0
    non_verifiables: int = 0
    insuffisantes: int = 0
    valeurs_contredites: int = 0
    sources_consultees: list[str] = []
    libelle: str


class Repli(BaseModel):
    """Pourquoi l'analyse a été faite par les règles locales plutôt que par l'IA."""

    code: str
    message: str


# État d'une analyse (moteur 4) :
# - « complete »  : extraction par l'IA, jugement du sens par l'IA et consultation des sources citées
#                   menés à bien (ce qui ne veut pas dire que tout a pu être vérifié) ;
# - « degradee »  : une étape n'a pas pu être menée (IA indisponible, registre injoignable, contenu de
#                   l'article inaccessible, mode de secours) : le rapport le dit, et ne vaut pas
#                   vérification scientifique complète ;
# - « echouee »   : aucune analyse n'a pu être produite (erreur rendue au visiteur, rien d'archivé).
EtatAnalyse = Literal["complete", "degradee", "echouee"]
ServiceExterne = Literal["ia", "ia_verification", "crossref", "europepmc", "editeur", "contenu", "regles"]


class Degradation(BaseModel):
    """Une étape de l'analyse qui n'a pas pu être menée, et pourquoi."""

    service: ServiceExterne
    code: str
    message: str  # en clair, pour un visiteur ; jamais de clé ni de détail du serveur
    # Vrai : panne passagère (réseau, quota) : l'analyse sera refaite à la prochaine demande.
    # Faux : limite durable (article non accessible, mode de secours demandé).
    transitoire: bool = False


CategorieIncertitude = Literal[
    "non_verifiee", "partielle", "source_insuffisante", "source_inaccessible", "contenu_inaccessible",
    "metadonnees_incompletes", "reference_non_pertinente", "reference_non_identifiee", "panne_externe",
    "mode_secours", "plafond", "opinion", "extrapolation",
]


class PointIncertain(BaseModel):
    """Ce qui reste incertain dans l'analyse de CE texte (jamais un avertissement générique)."""

    categorie: CategorieIncertitude
    importance: Literal["importante", "secondaire"]
    affirmation_id: int | None = None
    affirmation: str | None = None  # l'énoncé concerné, tel qu'extrait du texte
    statut: str  # statut de vérification, ou état de la source / du service
    raison: str
    service: str | None = None  # source ou service concerné (Crossref, Europe PMC, article…)
    pour_verifier: str  # ce qui permettrait de trancher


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
    # Confrontation aux sources : références citées (DOI) et bilan des vérifications.
    references: list[ReferenceBiblio] = []
    verification: SyntheseVerification | None = None
    # Chaque source repérée, avec les affirmations qu'elle permet réellement de vérifier.
    sources: list["SourceIdentifiee"] = []
    analyse_id: str | None = None
    archivage: str | None = None
    # Vrai quand ce titre et ce texte exacts avaient déjà été analysés : le rapport rendu est
    # celui archivé la première fois (aucune nouvelle analyse, aucun nouveau document).
    reutilise: bool = False
    # Moteur 4 : état de l'analyse et étapes qui n'ont pas pu être menées. Les analyses archivées
    # avant le moteur 4 n'ont pas ces champs : elles sont lues comme « complete » sans détail.
    etat: EtatAnalyse = "complete"
    degradations: list[Degradation] = []
    # Ce qui reste incertain dans ce texte, et ce qui a effectivement été vérifié.
    incertitudes: list[PointIncertain] = []
    verifie: list[str] = []
    # L'extraction par l'IA a été relue dans le cache des extractions validées (même texte, même titre,
    # même modèle, même version du moteur) : aucun nouvel appel à l'IA pour l'extraction.
    extraction_en_cache: bool = False


from app.schemas.evidence import Rattachement  # noqa: E402

Decomposition.model_rebuild()
Fiabilite.model_rebuild()
ReferenceBiblio.model_rebuild()
Affirmation.model_rebuild()

AnalyzeResponse.model_rebuild()
