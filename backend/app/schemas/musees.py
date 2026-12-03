"""Schémas des domaines et des musées créés à partir d'une archive.

Relations (MongoDB) :
- « domaines » : les domaines du Musée (id unique). Les 4 premiers viennent de
  app/config/domaines.json (migration) ; un visiteur peut en ajouter un depuis la création
  d'un musée, uniquement parmi la liste prédéfinie app/config/domaines_proposes.json
  (POST /api/domaines), et jamais deux fois sous le même nom.
- « fiches » : les salles officielles du musée ; chacune porte un `domaine_id`.
- « musees » : les musées créés par un visiteur à partir d'une archive (collection
  « analyses »). Chacun appartient à UN domaine (`domaine_id`) et garde la référence de
  son archive d'origine (`archive_id`). Un domaine contient plusieurs musées.

Ces musées ne deviennent jamais des fiches : ils ne portent pas de sources vérifiées.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.archives import OrigineAnalyse

IDENTIFIANT = r"^[a-z0-9][a-z0-9_-]*$"


class Domaine(BaseModel):
    id: str = Field(pattern=IDENTIFIANT, max_length=40)
    titre: str = Field(min_length=2, max_length=60)
    # Clé d'icône interprétée par le frontend (aucune image stockée).
    icone: str = Field(min_length=1, max_length=40)
    ordre: int = 0
    # Facultative : les domaines issus de la migration n'en ont pas.
    description: str | None = Field(None, max_length=200)


class DomaineResume(Domaine):
    """Domaine avec le nombre de salles officielles et de musées qui lui appartiennent."""

    fiches: int
    musees: int


class DomainePropose(BaseModel):
    """Entrée de la liste prédéfinie, avec son état dans MongoDB."""

    titre: str
    icone: str
    existe: bool
    # Identifiant du domaine déjà présent dans la collection « domaines », sinon None.
    domaine_id: str | None = None


class DemandeDomaine(BaseModel):
    """Domaine choisi dans la liste prédéfinie. L'identifiant est calculé par le serveur."""

    model_config = ConfigDict(str_strip_whitespace=True)

    titre: str = Field(min_length=2, max_length=60)


class AjoutDomaine(BaseModel):
    """Réponse d'un ajout : le domaine (créé, ou déjà présent et simplement renvoyé)."""

    domaine: DomaineResume
    cree: bool


class DemandeMusee(BaseModel):
    """Ce que le navigateur envoie. Le domaine et l'archive sont vérifiés par le serveur."""

    model_config = ConfigDict(str_strip_whitespace=True)

    archive_id: str = Field(min_length=1, max_length=64)
    domaine_id: str = Field(min_length=1, max_length=40)
    nom: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=600)


class ApercuArchive(BaseModel):
    """Informations d'affichage copiées de l'archive au moment de la création.

    Elles permettent d'afficher le musée même si l'archive est supprimée plus tard
    (la suppression d'archive reste libre, comme aujourd'hui).
    """

    titre: str | None
    extrait: str
    synthese: str
    nb_affirmations: int
    origine: OrigineAnalyse
    fiche_id: str | None
    archive_cree_le: datetime
    fiabilite: int | None = None


class Musee(BaseModel):
    id: str
    nom: str
    description: str
    domaine_id: str
    archive_id: str
    cree_le: datetime
    affichage: ApercuArchive
    proprietaire: str | None = None


class MuseeDetail(Musee):
    domaine: Domaine
    # False si l'archive d'origine a été supprimée depuis la création du musée.
    archive_disponible: bool
