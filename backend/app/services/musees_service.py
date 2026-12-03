"""Domaines et musées créés à partir d'une archive (collections « domaines » et « musees »).

- Les domaines sont lus dans MongoDB ; l'API n'en crée jamais.
- Créer un musée : le domaine doit exister dans « domaines », l'archive dans « analyses ».
  Une même archive peut servir à plusieurs musées, mais pas deux fois dans le même domaine
  (index unique archive_domaine_unique ; doublon → 409).
- Le musée garde `archive_id` et une copie des informations d'affichage de l'archive.
"""

import json
import re
import unicodedata
import uuid
from datetime import datetime, timezone
from pathlib import Path

from pymongo import ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError

from app.schemas.musees import (
    AjoutDomaine,
    ApercuArchive,
    DemandeDomaine,
    DemandeMusee,
    Domaine,
    DomainePropose,
    DomaineResume,
    Musee,
    MuseeDetail,
)
from app.services.base_donnees import ANALYSES, DOMAINES, FICHES, MUSEES, base
from app.services.groq_service import ErreurAnalyse

SANS_ID = {"_id": False}


def lister_domaines() -> list[DomaineResume]:
    db = base()
    domaines = [Domaine.model_validate(d) for d in db[DOMAINES].find({}, SANS_ID).sort([("ordre", ASCENDING), ("id", ASCENDING)])]
    return [
        DomaineResume(
            **d.model_dump(),
            fiches=db[FICHES].count_documents({"domaine_id": d.id}),
            musees=db[MUSEES].count_documents({"domaine_id": d.id}),
        )
        for d in domaines
    ]


def _sans_accents(texte: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texte) if unicodedata.category(c) != "Mn")


def _cle_nom(titre: str) -> str:
    """Nom comparable : espaces réduits, sans majuscules ni accents (« Énergie » = « energie »)."""
    return _sans_accents(" ".join(titre.split())).casefold()


def _identifiant(titre: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", _cle_nom(titre)).strip("-")[:40].strip("-")


FICHIER_PROPOSES = Path(__file__).resolve().parents[1] / "config" / "domaines_proposes.json"


def _proposes() -> list[dict]:
    """Liste prédéfinie des domaines qu'un visiteur peut ajouter (titre + clé d'icône)."""
    return json.loads(FICHIER_PROPOSES.read_text("utf-8"))


def domaines_proposes() -> list[DomainePropose]:
    """La liste prédéfinie, chaque entrée marquée « déjà présente » ou non dans MongoDB."""
    existants = {_cle_nom(d["titre"]): d["id"] for d in base()[DOMAINES].find({}, {"_id": False, "id": True, "titre": True})}
    ids = set(existants.values())
    resultat = []
    for p in _proposes():
        domaine_id = existants.get(_cle_nom(p["titre"])) or (_identifiant(p["titre"]) if _identifiant(p["titre"]) in ids else None)
        resultat.append(DomainePropose(titre=p["titre"], icone=p["icone"], existe=domaine_id is not None, domaine_id=domaine_id))
    return resultat


def _resume(doc: dict) -> DomaineResume:
    db = base()
    return DomaineResume(
        **Domaine.model_validate(doc).model_dump(),
        fiches=db[FICHES].count_documents({"domaine_id": doc["id"]}),
        musees=db[MUSEES].count_documents({"domaine_id": doc["id"]}),
    )


def creer_domaine(demande: DemandeDomaine) -> AjoutDomaine:
    """Ajoute un domaine de la liste prédéfinie. S'il existe déjà, il est renvoyé sans doublon."""
    db = base()
    propose = next((p for p in _proposes() if _cle_nom(p["titre"]) == _cle_nom(demande.titre)), None)
    if propose is None:
        raise ErreurAnalyse(422, "domaine_non_propose", "Choisissez un domaine dans la liste proposée.")
    titre, identifiant = propose["titre"], _identifiant(propose["titre"])
    existants = list(db[DOMAINES].find({}, {"_id": False}))
    deja = next((d for d in existants if _cle_nom(d["titre"]) == _cle_nom(titre) or d["id"] == identifiant), None)
    if deja:
        return AjoutDomaine(domaine=_resume(deja), cree=False)
    domaine = Domaine(
        id=identifiant,
        titre=titre,
        icone=propose["icone"],
        ordre=max((d.get("ordre", 0) for d in existants), default=-1) + 1,
    )
    try:
        db[DOMAINES].insert_one(domaine.model_dump(exclude_none=True))
    except DuplicateKeyError:  # ajout simultané du même domaine : on renvoie celui qui existe
        return AjoutDomaine(domaine=_resume(db[DOMAINES].find_one({"id": identifiant}, {"_id": False})), cree=False)
    return AjoutDomaine(domaine=DomaineResume(**domaine.model_dump(), fiches=0, musees=0), cree=True)


def lire_domaine(domaine_id: str) -> Domaine | None:
    doc = base()[DOMAINES].find_one({"id": domaine_id}, SANS_ID)
    return Domaine.model_validate(doc) if doc else None


def _domaine_ou_404(domaine_id: str) -> Domaine:
    domaine = lire_domaine(domaine_id)
    if domaine is None:
        raise ErreurAnalyse(404, "domaine_inconnu", "Ce domaine n’existe pas dans le Musée.")
    return domaine


def lister_musees(domaine_id: str | None = None) -> list[Musee]:
    filtre = {}
    if domaine_id is not None:
        _domaine_ou_404(domaine_id)
        filtre = {"domaine_id": domaine_id}
    curseur = base()[MUSEES].find(filtre, SANS_ID).sort([("domaine_id", ASCENDING), ("cree_le", DESCENDING)])
    return [Musee.model_validate(d) for d in curseur]


def lire_musee(identifiant: str) -> MuseeDetail:
    db = base()
    doc = db[MUSEES].find_one({"id": identifiant}, SANS_ID)
    if doc is None:
        raise ErreurAnalyse(404, "musee_introuvable", "Ce musée n’existe pas.")
    musee = Musee.model_validate(doc)
    domaine = lire_domaine(musee.domaine_id)
    if domaine is None:  # ne devrait jamais arriver : la création vérifie le domaine
        raise ErreurAnalyse(500, "domaine_manquant", "Le domaine de ce musée est introuvable : l’équipe doit corriger la base.")
    return MuseeDetail(
        **musee.model_dump(),
        domaine=domaine,
        archive_disponible=db[ANALYSES].count_documents({"id": musee.archive_id}, limit=1) == 1,
    )


def creer_musee(demande: DemandeMusee) -> Musee:
    db = base()
    if lire_domaine(demande.domaine_id) is None:
        raise ErreurAnalyse(422, "domaine_invalide", "Choisissez un domaine existant du Musée.")
    archive = db[ANALYSES].find_one({"id": demande.archive_id}, {"_id": False, "texte": False, "references_catalogue": False})
    if archive is None:
        raise ErreurAnalyse(404, "archive_introuvable", "Cette archive n’existe pas, ou elle a été supprimée.")
    if db[MUSEES].count_documents({"archive_id": demande.archive_id, "domaine_id": demande.domaine_id}, limit=1):
        raise ErreurAnalyse(409, "musee_en_double", "Un musée existe déjà pour cette archive dans ce domaine.")

    fiabilite = (archive.get("rapport") or {}).get("fiabilite") or {}
    musee = Musee(
        id=uuid.uuid4().hex,
        nom=demande.nom,
        description=demande.description,
        domaine_id=demande.domaine_id,
        archive_id=demande.archive_id,
        cree_le=datetime.now(timezone.utc),
        affichage=ApercuArchive(
            titre=archive.get("titre"),
            extrait=archive["extrait"],
            synthese=archive["synthese"],
            nb_affirmations=archive["nb_affirmations"],
            origine=archive["origine"],
            fiche_id=archive.get("fiche_id"),
            archive_cree_le=archive["cree_le"],
            fiabilite=fiabilite.get("pourcentage"),
        ),
    )
    try:
        db[MUSEES].insert_one(musee.model_dump())
    except DuplicateKeyError as e:  # deux créations simultanées : l'index unique tranche
        raise ErreurAnalyse(409, "musee_en_double", "Un musée existe déjà pour cette archive dans ce domaine.") from e
    return musee

