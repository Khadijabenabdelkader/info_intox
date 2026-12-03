"""Migration du catalogue data/fiches.json vers la collection MongoDB « fiches ».

Règles :
- le fichier JSON est validé en entier avant toute écriture (schémas, identifiants
  uniques, relations source → affirmation) : un fichier invalide n'écrit rien ;
- chaque fiche est écrite telle quelle, avec tous ses champs, par upsert sur « id » :
  le script est réexécutable sans doublon ;
- une fiche déjà présente et différente n'est remplacée que si on le demande
  explicitement (`ecraser=True`) ; sinon elle est signalée comme conflit ;
- aucune fiche absente du JSON n'est supprimée ; le JSON n'est jamais modifié ;
- après écriture, chaque fiche est relue et comparée au JSON.
"""

import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from pymongo.database import Database

from app.services.base_donnees import FICHES, preparer_index
from app.services.collection import PROJECTION, charger


@dataclass
class Bilan:
    fiches: int = 0
    affirmations: int = 0
    sources: int = 0
    creees: list[str] = field(default_factory=list)
    identiques: list[str] = field(default_factory=list)
    remplacees: list[str] = field(default_factory=list)
    conflits: list[str] = field(default_factory=list)
    hors_fichier: list[str] = field(default_factory=list)
    verifiees: list[str] = field(default_factory=list)
    ecarts: list[str] = field(default_factory=list)


def lire_fichier(chemin: Path) -> list[dict]:
    """Valide le fichier (exception si invalide) et renvoie les fiches brutes, champs complets."""
    charger(chemin)  # validation complète : schémas, unicité, relations affirmation_id
    return json.loads(chemin.read_text("utf-8"))


def migrer(db: Database, chemin: Path, *, simulation: bool = True, ecraser: bool = False) -> Bilan:
    fiches = lire_fichier(chemin)
    bilan = Bilan(
        fiches=len(fiches),
        affirmations=sum(len(f.get("affirmations", [])) for f in fiches),
        sources=sum(len(f.get("sources", [])) for f in fiches),
    )
    collection = db[FICHES]
    ids_fichier = {f["id"] for f in fiches}
    bilan.hors_fichier = sorted(d["id"] for d in collection.find({"id": {"$nin": list(ids_fichier)}}, {"id": True}))

    if not simulation:
        preparer_index(db)
    maintenant = datetime.now(timezone.utc)
    for ordre, fiche in enumerate(fiches):
        existante = collection.find_one({"id": fiche["id"]}, PROJECTION)
        if existante == fiche:
            bilan.identiques.append(fiche["id"])
            if not simulation:  # seul l'ordre d'affichage est tenu à jour
                collection.update_one({"id": fiche["id"]}, {"$set": {"_meta.ordre": ordre}})
            continue
        if existante is not None and not ecraser:
            bilan.conflits.append(fiche["id"])
            continue
        (bilan.remplacees if existante is not None else bilan.creees).append(fiche["id"])
        if not simulation:
            document = {**fiche, "_meta": {"ordre": ordre, "source": chemin.name, "migre_le": maintenant}}
            collection.replace_one({"id": fiche["id"]}, document, upsert=True)

    if not simulation:
        for fiche in fiches:
            if fiche["id"] in bilan.conflits:
                continue
            relue = collection.find_one({"id": fiche["id"]}, PROJECTION)
            (bilan.verifiees if relue == fiche else bilan.ecarts).append(fiche["id"])
    return bilan
