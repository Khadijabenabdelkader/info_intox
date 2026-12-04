"""Archives persistantes (MongoDB) : analyses du Truth Scanner et parties du jeu.

- Une analyse est enregistrée une seule fois, par la route qui l'a produite, avec son
  texte original, son rapport complet et ses liens réels vers le catalogue (tels que le
  serveur les a établis : aucune correspondance n'est ajoutée ici).
- Une partie est enregistrée avec ses placements ; la correction, le score et le niveau
  sont recalculés ici par le moteur déterministe : le serveur ne recopie jamais un score
  envoyé par le navigateur.
"""

import hashlib
import json
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone

from pydantic import ValidationError
from pymongo import DESCENDING
from pymongo.errors import DuplicateKeyError

from app.config.methode import METHODE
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


# ------------------------------------------------------------------ doublons
#
# Une combinaison exacte (titre, texte) correspond à une seule analyse archivée, pour un
# même point de départ : le Scanner libre, ou une salle du musée (fiche_id), car la salle
# change les preuves rattachées ; et pour une même version du moteur (methode.json :
# « version ») : quand la méthode change, le texte est réanalysé une fois, sans toucher aux
# archives précédentes. L'empreinte est un SHA-256 du titre et du texte tels que reçus (après le seul retrait des
# espaces en début et fin de champ, fait par AnalyzeRequest) : un espace intérieur, une
# ponctuation, une majuscule ou un mot différents donnent une autre empreinte. Aucune
# similarité de sens n'est utilisée.


def empreinte(titre: str | None, texte: str, fiche_id: str | None = None, version: str | None = None) -> str:
    """SHA-256 de (titre, texte, fiche_id, version du moteur), encodé sans ambiguïté (titre absent ≠ titre vide)."""
    cle = [titre, texte, fiche_id, version or METHODE["version"]]
    return hashlib.sha256(json.dumps(cle, ensure_ascii=False).encode("utf-8")).hexdigest()


def empreinte_demande(demande: AnalyzeRequest) -> str:
    return empreinte(demande.titre, demande.texte, demande.fiche_id)


def _rapport_archive(doc: dict) -> AnalyzeResponse | None:
    """Le rapport enregistré, tel que rendu la première fois, marqué comme réutilisé."""
    try:
        return AnalyzeResponse.model_validate({**doc["rapport"], "analyse_id": doc["id"], "archivage": None, "reutilise": True})
    except (KeyError, TypeError, ValidationError):
        return None  # rapport ancien ou abîmé : on refait l'analyse plutôt que d'afficher un rapport faux


def analyse_existante(demande: AnalyzeRequest) -> AnalyzeResponse | None:
    """Analyse déjà archivée pour exactement ce titre et ce texte, par cette version du moteur, ou None.

    Les analyses produites par une version antérieure (ou archivées avant l'empreinte) ne sont
    pas réutilisées : leur méthode n'est plus celle d'aujourd'hui. Elles restent intactes.
    """
    doc = base()[ANALYSES].find_one({"content_hash": empreinte_demande(demande)}, {"_id": False, "id": True, "rapport": True})
    return _rapport_archive(doc) if doc else None


# Verrou par empreinte : dans un même processus, deux demandes identiques simultanées
# n'appellent l'IA qu'une fois (la seconde attend, puis réutilise l'analyse archivée).
# Entre plusieurs processus, l'index unique sur « content_hash » garantit un seul document.
_verrous: dict[str, list] = {}
_garde = threading.Lock()


@contextmanager
def verrou_analyse(cle: str):
    with _garde:
        entree = _verrous.setdefault(cle, [threading.Lock(), 0])
        entree[1] += 1
    try:
        with entree[0]:
            yield
    finally:
        with _garde:
            entree[1] -= 1
            if entree[1] == 0:
                _verrous.pop(cle, None)


def reutilisable(rapport: AnalyzeResponse) -> bool:
    """Une analyse peut-elle servir de résultat pour une nouvelle demande identique ? (moteur 4)

    Seulement une analyse par l'IA, complète ou limitée par des causes durables (article non
    accessible en libre accès…) : la refaire donnerait la même chose. Jamais une analyse par les
    règles locales, même demandée par le visiteur : une demande ultérieure doit pouvoir obtenir
    l'analyse complète par l'IA. Jamais une analyse dégradée par une panne passagère (quota de
    l'IA, registre injoignable…) : elle sera refaite à la prochaine demande."""
    if rapport.mode != "ia":
        return False
    return rapport.etat == "complete" or not any(d.transitoire for d in rapport.degradations)


def enregistrer_analyse(demande: AnalyzeRequest, rapport: AnalyzeResponse) -> AnalyzeResponse:
    """Archive une analyse et rend le rapport avec son identifiant.

    - Analyse réutilisable : un document avec « content_hash » (index unique). Si la même analyse
      vient d'être archivée par une demande simultanée, rien n'est inséré : le rapport archivé est
      rendu. Les tentatives dégradées précédentes du même texte sont conservées et marquées
      « remplacee_par ».
    - Analyse par les règles locales, ou dégradée par une panne passagère : conservée SANS
      « content_hash » (jamais réutilisée comme résultat). Une nouvelle tentative encore dégradée met à jour ce même document (aucune
      nouvelle entrée dans les Archives) ; la première tentative complète en crée un nouveau.
    """
    identifiant = uuid.uuid4().hex
    references = _references(rapport)
    empreinte_texte = empreinte_demande(demande)
    garde = reutilisable(rapport)
    maintenant = datetime.now(timezone.utc)
    document = {
        "id": identifiant,
        "content_hash": empreinte_texte,
        "version_moteur": METHODE["version"],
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
        "etat": rapport.etat,
        "degradations": [d.model_dump() for d in rapport.degradations],
        "empreinte_essai": empreinte_texte,
        # Rapport complet : affirmations, entités, critères et scores, preuves rattachées…
        "rapport": rapport.model_copy(update={"analyse_id": None, "archivage": None, "reutilise": False}).model_dump(mode="json"),
    }
    col = base()[ANALYSES]
    if not garde:
        del document["content_hash"]
        precedente = col.find_one({"empreinte_essai": empreinte_texte, "etat": "degradee", "content_hash": {"$exists": False},
                                   "remplacee_par": {"$exists": False}}, {"_id": False, "id": True})
        if precedente is not None:
            maj = {k: v for k, v in document.items() if k not in ("id", "cree_le")}
            col.update_one({"id": precedente["id"]}, {"$set": {**maj, "derniere_tentative": maintenant}, "$inc": {"tentatives": 1}})
            return rapport.model_copy(update={"analyse_id": precedente["id"]})
        document["tentatives"] = 1
        col.insert_one(document)
        return rapport.model_copy(update={"analyse_id": identifiant})
    try:
        col.insert_one(document)
    except DuplicateKeyError:
        existante = analyse_existante(demande)
        if existante is not None:
            return existante
        raise
    col.update_many({"empreinte_essai": empreinte_texte, "etat": "degradee", "content_hash": {"$exists": False},
                     "remplacee_par": {"$exists": False}},
                    {"$set": {"remplacee_par": identifiant}})
    return rapport.model_copy(update={"analyse_id": identifiant})


# Résumé d'une enquête pour la liste des Archives : champs du document, plus le score, le
# verdict, le mode et le nombre de sources lus dans le rapport enregistré (sans renvoyer le
# rapport complet, qui n'est lu qu'à l'ouverture de l'enquête).
PROJECTION_RESUME = {
    "_id": 0,
    **{c: 1 for c in ("id", "cree_le", "titre", "extrait", "origine", "fiche_id", "nb_affirmations", "synthese", "references",
                      "etat", "remplacee_par")},
    "fiabilite": "$rapport.fiabilite.pourcentage",
    "verdict": "$rapport.fiabilite.categorie_libelle",
    "mode": "$rapport.mode",
    "nb_sources": {"$size": {"$ifNull": ["$rapport.sources", []]}},
}


def lister_analyses(limite: int = 50, saut: int = 0) -> ListeAnalyses:
    """Enquêtes réellement archivées dans la collection « analyses », de la plus récente à la plus ancienne."""
    curseur = base()[ANALYSES].aggregate([
        {"$sort": {"cree_le": DESCENDING}},
        {"$skip": saut},
        {"$limit": limite},
        {"$project": PROJECTION_RESUME},
    ])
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
