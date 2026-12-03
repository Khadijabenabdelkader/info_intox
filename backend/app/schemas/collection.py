"""Schémas de la collection du musée (collection MongoDB « fiches »).

Chaque fiche porte ses affirmations et ses sources documentaires (structure imbriquée).
Les garde-fous ci-dessous sont vérifiés à la migration et à chaque lecture.

Tous les champs présents dans les données sont conservés et transmis au frontend
(extra="allow") : lieu, inventaire, thèmes, résumé, illustration… même s'ils ne sont
pas déclarés ici.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator

TypeSource = Literal["support", "contradiction", "context", "insufficient"]


class Source(BaseModel):
    """Document réel, ouvert et vérifié par l'équipe ; extraits copiés mot pour mot."""

    model_config = ConfigDict(extra="allow")

    id: str
    affirmation_id: str
    type: TypeSource
    titre: str = Field(min_length=3)
    editeur: str
    url: HttpUrl
    date_publication: str | None = None
    langue: str = "fr"
    extraits: list[str] = Field(min_length=1)
    etablit: str
    n_etablit_pas: str
    directe: bool = False
    methode: str | None = None
    portee: str | None = None
    consulte_le: str | None = None

    @model_validator(mode="after")
    def coherence(self) -> "Source":
        # Seule une mesure directe du résultat peut soutenir ou contredire l'affirmation.
        if self.type in ("support", "contradiction") and not self.directe:
            raise ValueError(f"{self.id} : une source « {self.type} » doit être une mesure directe.")
        if self.type in ("context", "insufficient") and (self.directe or self.methode or self.portee):
            raise ValueError(f"{self.id} : une source « {self.type} » ne peut pas documenter méthode ou portée.")
        # Méthode et portée doivent être prouvées par un extrait de la source elle-même.
        for champ in ("methode", "portee"):
            valeur = getattr(self, champ)
            if valeur and not any(valeur in e for e in self.extraits):
                raise ValueError(f"{self.id} : « {champ} » doit être cité mot pour mot dans les extraits.")
        if any(not e.strip() for e in self.extraits):
            raise ValueError(f"{self.id} : extrait vide.")
        return self


class AffirmationFiche(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str
    texte: str = Field(min_length=3)
    # Protocole qu'il faudrait réunir pour prouver l'affirmation (texte du musée, pas une source).
    preuve_attendue: list[str] = []


class Fiche(BaseModel):
    model_config = ConfigDict(extra="allow")

    # Domaine du Musée : identifiant d'un document de la collection « domaines ».
    domaine_id: str | None = None
    id: str
    titre: str
    annee: int
    promesse: str
    affirmations: list[AffirmationFiche] = []
    sources: list[Source] = []

    @model_validator(mode="after")
    def rattachements(self) -> "Fiche":
        ids = {a.id for a in self.affirmations}
        for s in self.sources:
            if s.affirmation_id not in ids:
                raise ValueError(
                    f"Fiche « {self.id} » : la source « {s.id} » vise l’affirmation inconnue « {s.affirmation_id} »."
                )
        return self


class Catalogue(BaseModel):
    fiches: list[Fiche]

    @model_validator(mode="after")
    def identifiants_uniques(self) -> "Catalogue":
        for nom, ids in (
            ("fiche", [f.id for f in self.fiches]),
            ("affirmation", [a.id for f in self.fiches for a in f.affirmations]),
            ("source", [s.id for f in self.fiches for s in f.sources]),
        ):
            doublons = sorted({i for i in ids if ids.count(i) > 1})
            if doublons:
                raise ValueError(f"Identifiant de {nom} en double : {', '.join(doublons)}.")
        return self


class Demande(BaseModel):
    """Corps de l'ancien endpoint /analyser, conservé pour compatibilité."""

    texte: str = Field(min_length=1, max_length=4000)
    fiche_id: str | None = None
