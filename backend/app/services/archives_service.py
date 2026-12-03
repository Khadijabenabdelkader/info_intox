"""Archives persistantes (MongoDB) : analyses du Truth Scanner et parties du jeu.

- Une analyse est enregistrée une seule fois, par la route qui l'a produite, avec son
  texte original, son rapport complet et ses liens réels vers le catalogue (tels que le
  serveur les a établis : aucune correspondance n'est ajoutée ici).
- Une partie est enregistrée avec ses placements ; la correction, le score et le niveau
  sont recalculés ici par le moteur déterministe : le serveur ne recopie jamais un score
  envoyé par le navigateur.
"""

import uuid
from datetime import datetime, timezone

from pymongo import DESCENDING

from app.schemas.analysis import AnalyzeRequest, AnalyzeResponse
from app.schemas.archives import (
    AnalyseArchivee,
    DemandePartie,
    LigneCorrection,
    ListeAnalyses,
    PartieArchivee,
    ReferenceCatalogue,
    ResumeAnalyse,
)
from app.services import collection
from app.services.base_donnees import ANALYSES, PARTIES, base
from app.services.defis_service import zone_attendue
from app.services.groq_service import ErreurAnalyse

SANS_ID = {"_id": False}
CHAMPS_RESUME = {"_id": False, "rapport": False, "texte": False, "references_catalogue": False}


def _extrait(texte: str, n: int = 180) -> str:
    texte = " ".join(texte.split())
    return texte if len(texte) <= n else texte[: n - 1].rstrip() + "…"


# ------------------------------------------------------------------ analyses


def _references(rapport: AnalyzeResponse) -> list[ReferenceCatalogue]:
    enonces = {a.id: a.enonce for a in rapport.affirmations}
    fiches: dict = {}
    refs = []
    for p in rapport.preuves:
        fiche = fiches.setdefault(p.reference_id, collection.par_id(p.reference_id))
        sources = [
            {"id": s.id, "titre": s.titre, "type": s.type, "directe": s.directe, "url": str(s.url)}
            for s in (fiche.sources if fiche else [])
            if s.affirmation_id == p.affirmation_reference_id
        ]
        refs.append(ReferenceCatalogue(
            affirmation_extraite_id=p.affirmation_id,
            enonce_extrait=enonces.get(p.affirmation_id, ""),
            fiche_id=p.reference_id,
            affirmation_id=p.affirmation_reference_id,
            statut=p.statut,
            sources=sources,
        ))
    return refs


def enregistrer_analyse(demande: AnalyzeRequest, rapport: AnalyzeResponse) -> str:
    identifiant = uuid.uuid4().hex
    references = _references(rapport)
    document = {
        "id": identifiant,
        "cree_le": datetime.now(timezone.utc),
        "titre": rapport.titre,
        "texte": rapport.texte,
        "extrait": _extrait(rapport.texte),
        "origine": "musee" if demande.fiche_id else "libre",
        "fiche_id": demande.fiche_id,
        "nb_affirmations": len(rapport.affirmations),
        "synthese": rapport.synthese.libelle,
        "references": len(references),
        "references_catalogue": [r.model_dump() for r in references],
        "modele": rapport.modele,
        "proprietaire": None,
        # Rapport complet : affirmations, entités, critères et scores, preuves rattachées…
        "rapport": rapport.model_copy(update={"analyse_id": None, "archivage": None}).model_dump(mode="json"),
    }
    base()[ANALYSES].insert_one(document)
    return identifiant


def lister_analyses(limite: int = 50, saut: int = 0) -> ListeAnalyses:
    curseur = base()[ANALYSES].find({}, CHAMPS_RESUME).sort("cree_le", DESCENDING).skip(saut).limit(limite)
    return ListeAnalyses(
        analyses=[ResumeAnalyse.model_validate(d) for d in curseur],
        total=base()[ANALYSES].count_documents({}),
    )


def lire_analyse(identifiant: str) -> AnalyseArchivee:
    doc = base()[ANALYSES].find_one({"id": identifiant}, SANS_ID)
    if doc is None:
        raise ErreurAnalyse(404, "analyse_introuvable", "Cette enquête n’existe pas, ou elle a été supprimée.")
    doc["rapport"] = {**doc["rapport"], "analyse_id": identifiant}
    return AnalyseArchivee.model_validate(doc)


def supprimer_analyse(identifiant: str) -> None:
    if base()[ANALYSES].delete_one({"id": identifiant}).deleted_count == 0:
        raise ErreurAnalyse(404, "analyse_introuvable", "Cette enquête n’existe pas, ou elle a déjà été supprimée.")


# ------------------------------------------------------------------ parties

LETTRE = {"soutient": "A", "insuffisant": "B", "contredit": "C"}
NIVEAUX = [(1, "ARCHITECTE DE LA VÉRITÉ"), (2 / 3, "ESPRIT CRITIQUE"), (1 / 3, "EXPLORATEUR DE PREUVES"), (0, "OBSERVATEUR NOVICE")]


def _conclusion(zones: list[str]) -> str:
    """Même règle que conclusionDe (frontend/src/components/defi/architecte.ts)."""
    pour, contre = zones.count("A"), zones.count("C")
    if pour and contre:
        return "Sources contradictoires"
    if pour:
        return "Affirmation étayée"
    if contre:
        return "Affirmation contredite"
    return "Dossier insuffisant pour conclure"


def enregistrer_partie(d: DemandePartie) -> PartieArchivee:
    fiche = collection.par_id(d.fiche_id)
    if fiche is None:
        raise ErreurAnalyse(404, "fiche_inconnue", "Cette invention n’existe pas dans le catalogue du musée.")
    if not any(a.id == d.affirmation_id for a in fiche.affirmations):
        raise ErreurAnalyse(404, "affirmation_inconnue", "Cette affirmation n’appartient pas à la fiche choisie.")
    sources = [s for s in fiche.sources if s.affirmation_id == d.affirmation_id]
    ids = [s.id for s in sources]
    if not sources:
        raise ErreurAnalyse(422, "donnees_insuffisantes", "Aucune source n’est rattachée à cette affirmation.")
    if set(d.placements) - set(ids):
        raise ErreurAnalyse(422, "placements_invalides", "Les placements visent des sources qui n’appartiennent pas à cette affirmation.")

    correction = []
    for s in sources:
        choisie = d.placements.get(s.id)
        attendue = zone_attendue(s)
        correction.append(LigneCorrection(source_id=s.id, attendue=attendue, choisie=LETTRE[choisie] if choisie else None,
                                          juste=choisie is not None and LETTRE[choisie] == attendue))
    justes = sum(c.juste for c in correction)
    ratio = justes / len(correction)
    partie = PartieArchivee(
        id=uuid.uuid4().hex,
        cree_le=datetime.now(timezone.utc),
        fiche_id=fiche.id,
        affirmation_id=d.affirmation_id,
        source_ids=ids,
        difficulte=d.difficulte,
        variante=d.variante,
        placements={i: d.placements.get(i) for i in ids},
        correction=correction,
        justes=justes,
        total=len(correction),
        niveau=next(nom for seuil, nom in NIVEAUX if ratio >= seuil - 1e-9),
        conclusion=_conclusion([c.attendue for c in correction]),
    )
    base()[PARTIES].insert_one(partie.model_dump())
    return partie


def lister_parties(limite: int = 50) -> list[PartieArchivee]:
    return [PartieArchivee.model_validate(d) for d in base()[PARTIES].find({}, SANS_ID).sort("cree_le", DESCENDING).limit(limite)]


def lire_partie(identifiant: str) -> PartieArchivee:
    doc = base()[PARTIES].find_one({"id": identifiant}, SANS_ID)
    if doc is None:
        raise ErreurAnalyse(404, "partie_introuvable", "Cette partie n’existe pas.")
    return PartieArchivee.model_validate(doc)
