"""Evidence Map : sources des fiches, rattachement aux affirmations, synthèse.

Les sources sont un champ de chaque fiche (collection MongoDB « fiches », via le module d'accès unique
app.services.collection). Le backend les retrouve par l'identifiant de la fiche.

Lien entre une affirmation extraite par le Truth Scanner et une affirmation de fiche :
- avec un fiche_id : les sources de cette fiche sont utilisées directement, même si le
  visiteur a reformulé la promesse ;
- en texte libre (sans fiche_id) : règle explicable « même chiffre + mots-clés ».
"""

import re
import unicodedata

from app.schemas.collection import AffirmationFiche, Fiche
from app.schemas.evidence import (
    AffirmationReference,
    EvaluationPreuves,
    EvidenceMap,
    Rattachement,
    Repartition,
    Reperes,
    ResumeEvidence,
    Source,
    Synthese,
)
from app.services import collection
from app.services.math_engine import AVERTISSEMENT, evaluer_preuves


def sources_de(fiche: Fiche, affirmation_id: str) -> list[Source]:
    return [s for s in fiche.sources if s.affirmation_id == affirmation_id]


def _repartition(sources: list[Source]) -> Repartition:
    r = Repartition()
    for s in sources:
        setattr(r, s.type, getattr(r, s.type) + 1)
    return r


# --------------------------------------------------------------------------- repères du texte libre

_VIDES = {
    "cette", "dans", "toutes", "tous", "tout", "toute", "avec", "pour", "sans", "plus", "moins", "leur",
    "leurs", "elle", "elles", "sont", "entre", "chez", "depuis", "notre", "votre", "aussi", "mais",
}


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s)


def _racine(mot: str) -> str:
    return _norm(mot).strip()[:6]


def _nombres(texte: str) -> set[str]:
    return set(re.findall(r"\d+(?:[.,]\d+)?", texte))


def _mots(texte: str) -> list[str]:
    """Mots porteurs de sens d'un texte, dans leur graphie d'origine (sans doublon)."""
    vus: dict[str, str] = {}
    for m in re.findall(r"[^\W\d_]+", texte):
        n = _norm(m).strip()
        if len(n) > 3 and n not in _VIDES:
            vus.setdefault(n[:6], m.lower())
    return list(vus.values())


def reperes(a: AffirmationFiche) -> Reperes:
    return Reperes(nombres=sorted(_nombres(a.texte)), mots=_mots(a.texte))


def _commun(texte: str, a: AffirmationFiche) -> list[str]:
    racines = {_racine(m) for m in _mots(texte)}
    return [m for m in reperes(a).mots if _racine(m) in racines]


def correspond(texte: str, a: AffirmationFiche) -> str | None:
    """Règle du texte libre : mêmes nombres, et au moins deux tiers des mots-clés."""
    r = reperes(a)
    if not r.mots or any(n not in _nombres(texte) for n in r.nombres):
        return None
    communs = _commun(texte, a)
    if len(communs) < max(1, round(len(r.mots) * 2 / 3)):
        return None
    parts = [f"même valeur chiffrée ({', '.join(r.nombres)})"] if r.nombres else []
    parts.append(f"mots-clés retrouvés : {', '.join(communs)}")
    return "Rattachée par " + " et ".join(parts) + "."


# --------------------------------------------------------------------------- carte


def _synthese(a: AffirmationFiche, sources: list[Source], ev: EvaluationPreuves) -> Synthese:
    contexte = [s for s in sources if s.type == "context"]
    insuffisantes = [s for s in sources if s.type == "insufficient"]
    favorables = [s for s in sources if s.type == "support"]
    contraires = [s for s in sources if s.type == "contradiction"]

    etabli: list[str] = []
    if contexte:
        etabli.append(
            f"{len(contexte)} source{'s' if len(contexte) > 1 else ''} de contexte "
            f"document{'ent' if len(contexte) > 1 else 'e'} le principe invoqué. {contexte[0].etablit}"
        )
    for s in insuffisantes:
        etabli.append(f"« {s.titre} » : {s.etablit[0].lower() + s.etablit[1:]}")
    for s in favorables:
        etabli.append(f"Mesure favorable — « {s.titre} » : {s.etablit[0].lower() + s.etablit[1:]}")
    for s in contraires:
        etabli.append(f"Mesure contraire — « {s.titre} » : {s.etablit[0].lower() + s.etablit[1:]}")
    if not etabli:
        etabli.append("Aucune source documentaire n’a encore été rattachée à cette affirmation.")

    a_verifier = [] if ev.statut == "etayee" else list(a.preuve_attendue)

    limites = [AVERTISSEMENT.replace("dans le texte", "dans les sources")]
    if not favorables and not contraires:
        limites.insert(
            0,
            "Aucune mesure directe n’est disponible : tant que le résultat n’a pas été mesuré dans les "
            "conditions où il est annoncé, il reste une promesse.",
        )
    if contexte:
        limites.append("Une source qui explique un principe scientifique ne prouve pas un résultat chiffré.")
    limites.append("Les sources ont été sélectionnées par l’équipe du musée : la liste n’est pas exhaustive.")
    return Synthese(etabli=etabli, a_verifier=a_verifier, limites=limites)


def _resoudre(identifiant: str) -> tuple[Fiche, AffirmationFiche] | None:
    """id de fiche (affirmation principale), ou id d'affirmation (compatibilité)."""
    f = collection.par_id(identifiant)
    if f is not None:
        return (f, f.affirmations[0]) if f.affirmations else None
    return collection.affirmation(identifiant)


def carte(identifiant: str) -> EvidenceMap | None:
    trouve = _resoudre(identifiant)
    if trouve is None:
        return None
    fiche, a = trouve
    sources = sources_de(fiche, a.id)
    ev = evaluer_preuves(sources)
    dates = sorted({s.consulte_le for s in sources if s.consulte_le})
    return EvidenceMap(
        affirmation=AffirmationReference(
            id=a.id, fiche_id=fiche.id, enonce=a.texte, reperes=reperes(a), preuve_attendue=a.preuve_attendue,
        ),
        sources=sources,
        repartition=_repartition(sources),
        evaluation=ev,
        synthese=_synthese(a, sources, ev),
        consulte_le=dates[-1] if dates else "",
    )


def resumes() -> list[ResumeEvidence]:
    """Un dossier par affirmation, dans l'ordre des fiches.

    La première affirmation d'une fiche reste son affirmation principale et garde
    l'identifiant de la fiche (contrat historique : /preuves/{id de fiche}). Les affirmations
    suivantes sont publiées sous leur propre identifiant, que /api/evidence/{id} résout aussi.
    """
    res = []
    for f in collection.toutes():
        for rang, a in enumerate(f.affirmations):
            sources = sources_de(f, a.id)
            ev = evaluer_preuves(sources)
            res.append(ResumeEvidence(
                id=f.id if rang == 0 else a.id, fiche_id=f.id, enonce=a.texte, repartition=_repartition(sources),
                statut=ev.statut, statut_libelle=ev.statut_libelle, libelle=ev.libelle,
            ))
    return res


# --------------------------------------------------------------------------- rattachement


def _lien(aff_id: int, fiche: Fiche, a: AffirmationFiche, raison: str) -> Rattachement:
    sources = sources_de(fiche, a.id)
    ev = evaluer_preuves(sources)
    return Rattachement(
        affirmation_id=aff_id, reference_id=fiche.id, affirmation_reference_id=a.id, raison=raison,
        statut=ev.statut, statut_libelle=ev.statut_libelle, libelle=ev.libelle, repartition=_repartition(sources),
    )


def rattacher(affirmations: list[tuple[int, str]], fiche_id: str | None) -> list[Rattachement]:
    """Relie les affirmations extraites (id, texte) aux affirmations des fiches."""
    fiche = collection.par_id(fiche_id) if fiche_id else None

    if fiche is not None and fiche.affirmations:
        # La fiche est connue : ses sources s'appliquent, même à une promesse reformulée.
        # Chaque affirmation de la fiche est reliée à l'affirmation extraite la plus proche
        # (mots-clés communs ; à égalité, la première du texte).
        res: list[Rattachement] = []
        libres = list(affirmations)
        for a in fiche.affirmations:
            if not libres:
                break
            aff_id, texte = max(libres, key=lambda x: (len(_commun(x[1], a)), -x[0]))
            libres.remove((aff_id, texte))
            raison = f"Rattachée par la fiche « {fiche.titre} », examinée depuis sa salle"
            communs = _commun(texte, a)
            raison += f" (mots-clés communs : {', '.join(communs)})." if communs else "."
            res.append(_lien(aff_id, fiche, a, raison))
        return res

    # Texte libre : la règle « même chiffre + mots-clés », sur toute la collection.
    res = []
    for aff_id, texte in affirmations:
        for f in collection.toutes():
            a = next((x for x in f.affirmations if correspond(texte, x)), None)
            if a is not None:
                res.append(_lien(aff_id, f, a, correspond(texte, a) or ""))
                break
    return res
