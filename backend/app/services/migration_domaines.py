"""Migration des domaines : collection « domaines » + `domaine_id` sur chaque fiche.

Règles :
- les domaines viennent de app/config/domaines.json (les 4 domaines déjà utilisés par le
  Musée) ; un domaine absent est créé, un domaine identique est laissé tel quel, un domaine
  présent mais différent est signalé comme conflit et n'est jamais écrasé ;
- chaque fiche reçoit le `domaine_id` de la table CORRESPONDANCE ci-dessous, établie à
  partir de son contenu réel (promesse, thèmes) et validée par l'équipe ;
- une fiche absente de la table n'est PAS rattachée au hasard : elle est signalée ;
- une fiche qui a déjà un autre `domaine_id` n'est pas modifiée (conflit signalé) ;
- rien n'est supprimé ; la migration est réexécutable sans doublon ;
- après écriture, on vérifie que chaque fiche pointe vers un domaine existant.
"""

import json
from dataclasses import dataclass, field
from pathlib import Path

from pymongo.database import Database

from app.schemas.musees import Domaine
from app.services.base_donnees import DOMAINES, FICHES, preparer_index

FICHIER_DOMAINES = Path(__file__).resolve().parents[1] / "config" / "domaines.json"

# fiche_id → (domaine_id, justification tirée de la fiche réelle)
CORRESPONDANCE: dict[str, tuple[str, str]] = {
    "vaccin-arnm": ("sante", "vaccin contre la Covid-19 ; thème « Science et médecine »"),
    "vaccin-hpv-col": ("sante", "vaccination HPV et cancer du col de l'utérus"),
    "vaccin-ror-autisme": ("sante", "vaccin ROR (rougeole, oreillons, rubéole) et autisme"),
    "gelule-beta-carotene": ("sante", "gélule de bêta-carotène et cancer du poumon"),
    # Cas ambigu (pollution de l'air / plomb dans le sang) : Environnement, validé par l'équipe.
    "essence-sans-plomb": ("environnement", "retrait du plomb de l'essence (pollution de l'air) ; choix validé"),
    "facade-respirante": ("architecture", "façade de bâtiment et température des salles de classe"),
    "centrale-fusion": ("energie", "centrale à fusion nucléaire alimentant une ville en électricité"),
}


@dataclass
class BilanDomaines:
    domaines_crees: list[str] = field(default_factory=list)
    domaines_identiques: list[str] = field(default_factory=list)
    domaines_conflits: list[str] = field(default_factory=list)
    fiches_associees: list[str] = field(default_factory=list)
    fiches_deja_associees: list[str] = field(default_factory=list)
    fiches_conflits: list[str] = field(default_factory=list)
    fiches_sans_correspondance: list[str] = field(default_factory=list)
    # Vérification après écriture : fiches sans domaine_id valide.
    fiches_sans_domaine_valide: list[str] = field(default_factory=list)


def lire_domaines(chemin: Path = FICHIER_DOMAINES) -> list[dict]:
    brut = json.loads(chemin.read_text("utf-8"))
    domaines = [Domaine.model_validate(d).model_dump(exclude_none=True) for d in brut]
    ids = [d["id"] for d in domaines]
    if len(ids) != len(set(ids)):
        raise ValueError("domaines.json contient un identifiant en double.")
    return domaines


def migrer_domaines(db: Database, *, simulation: bool = True, chemin: Path = FICHIER_DOMAINES) -> BilanDomaines:
    bilan = BilanDomaines()
    domaines = lire_domaines(chemin)
    if not simulation:
        preparer_index(db)

    for d in domaines:
        existant = db[DOMAINES].find_one({"id": d["id"]}, {"_id": False})
        if existant == d:
            bilan.domaines_identiques.append(d["id"])
        elif existant is not None:
            bilan.domaines_conflits.append(d["id"])
        else:
            bilan.domaines_crees.append(d["id"])
            if not simulation:
                db[DOMAINES].insert_one(dict(d))

    connus = {d["id"] for d in domaines} | {d["id"] for d in db[DOMAINES].find({}, {"id": True})}
    for fiche in db[FICHES].find({}, {"_id": False, "id": True, "domaine_id": True}).sort("id", 1):
        fid, actuel = fiche["id"], fiche.get("domaine_id")
        cible = CORRESPONDANCE.get(fid, (None, ""))[0]
        if cible is None or cible not in connus:
            bilan.fiches_sans_correspondance.append(fid)
        elif actuel == cible:
            bilan.fiches_deja_associees.append(fid)
        elif actuel is not None:
            bilan.fiches_conflits.append(fid)
        else:
            bilan.fiches_associees.append(fid)
            if not simulation:
                db[FICHES].update_one({"id": fid, "domaine_id": {"$in": [None]}}, {"$set": {"domaine_id": cible}})

    if not simulation:
        existants = {d["id"] for d in db[DOMAINES].find({}, {"id": True})}
        bilan.fiches_sans_domaine_valide = sorted(
            f["id"] for f in db[FICHES].find({}, {"id": True, "domaine_id": True}) if f.get("domaine_id") not in existants
        )
    return bilan
