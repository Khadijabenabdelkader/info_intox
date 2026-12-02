"""Mathematical Truth Engine — prototype à trois critères.

Le score d'une affirmation est une somme explicable :

    score = [source identifiable] + [méthode expliquée] + [portée précisée]  ∈ {0, 1, 2, 3}

Un critère vaut 1 seulement si le texte contient un passage qui le prouve, et si ce
passage a été retrouvé mot pour mot dans le texte. Sans preuve, il vaut 0.

Ce score mesure la documentation disponible dans le texte. Il ne mesure pas la
probabilité que l'affirmation soit vraie.
"""

import re
from dataclasses import dataclass
from typing import TYPE_CHECKING

from app.schemas.analysis import (
    AffirmationLlm,
    Critere,
    EvaluationDocumentaire,
    Passage,
    Synthese,
)
from app.services.claim_extractor import localiser

if TYPE_CHECKING:
    from app.schemas.evidence import EvaluationPreuves, Source

AVERTISSEMENT = (
    "Ce résultat mesure la documentation présente dans le texte, "
    "pas la probabilité que l'affirmation soit vraie."
)


@dataclass(frozen=True)
class DefinitionCritere:
    cle: str
    libelle: str
    question: str
    si_absent: str


CRITERES: tuple[DefinitionCritere, ...] = (
    DefinitionCritere(
        "source",
        "Source identifiable",
        "Qui l’affirme, et où peut-on le vérifier ?",
        "Aucune source identifiable : ni étude, ni organisme, ni publication nommée ne permet "
        "de remonter à l’origine de cette affirmation.",
    ),
    DefinitionCritere(
        "methode",
        "Méthode expliquée",
        "Comment le résultat a-t-il été obtenu ?",
        "La méthode n’est pas expliquée : le texte ne dit pas comment le résultat a été mesuré "
        "ou calculé (instrument, protocole, durée, comparaison).",
    ),
    DefinitionCritere(
        "portee",
        "Portée précisée",
        "Où, quand et sur quoi l’affirmation s’applique-t-elle ?",
        "La portée n’est pas délimitée : on ignore dans quelles conditions, sur quel périmètre "
        "ou sur combien de cas l’affirmation a été établie.",
    ),
)

# Quantificateurs universels : ils étendent une affirmation au lieu de la délimiter.
_UNIVERSEL = re.compile(
    r"\b(tout|toute|tous|toutes|chaque|partout|toujours|jamais|aucune?|n'importe)\b|100\s?%",
    re.IGNORECASE,
)


def generalisation(passage: str) -> str | None:
    """Renvoie le quantificateur universel d'un passage s'il n'est pas chiffré, sinon None."""
    m = _UNIVERSEL.search(passage.replace("’", "'"))
    if m and not re.search(r"\d", passage.replace(m.group(), "")):
        return m.group()
    return None


def _accord(score: int) -> str:
    return "élément documenté" if score == 1 else "éléments documentés"


def evaluer(affirmation: AffirmationLlm, passage_affirmation: Passage, texte: str) -> EvaluationDocumentaire:
    criteres: list[Critere] = []
    for d in CRITERES:
        indice = getattr(affirmation, d.cle)
        base = {"cle": d.cle, "libelle": d.libelle, "question": d.question}

        if not (indice.present and indice.extrait):
            explication = d.si_absent
            mot = generalisation(passage_affirmation.texte) if d.cle == "portee" else None
            if mot:
                explication += f" Le mot « {mot} » étend l’affirmation sans la délimiter."
            criteres.append(Critere(**base, documente=False, explication=explication))
            continue

        preuve = localiser(indice.extrait, texte)
        if preuve is None:
            criteres.append(Critere(
                **base,
                documente=False,
                non_verifie=True,
                explication="Le modèle a signalé cet élément, mais le passage qu’il cite est "
                "introuvable dans le texte : il n’est donc pas compté.",
            ))
            continue

        mot = generalisation(preuve.texte) if d.cle == "portee" else None
        if mot:
            criteres.append(Critere(
                **base,
                documente=False,
                passage=preuve,
                explication=f"« {preuve.texte} » généralise au lieu de délimiter : le mot « {mot} » "
                "ne précise ni lieu, ni période, ni nombre de cas mesurés.",
            ))
            continue

        criteres.append(Critere(
            **base,
            documente=True,
            passage=preuve,
            explication=indice.explication.strip() or "Le texte fournit cet élément.",
        ))

    score = sum(c.documente for c in criteres)
    return EvaluationDocumentaire(
        score=score,
        total=len(CRITERES),
        libelle=f"{score}/{len(CRITERES)} {_accord(score)}",
        criteres=criteres,
        manquants=[c.libelle for c in criteres if not c.documente],
    )


def evaluer_preuves(sources: "list[Source]") -> "EvaluationPreuves":
    """Niveau de preuve d'une affirmation d'après ses sources documentaires (Evidence Map).

    Mêmes trois critères, même règle : un critère ne compte que s'il est prouvé.
    Seules les sources directes (mesures du résultat lui-même : « support » ou
    « contradiction ») peuvent les remplir. Une source de contexte explique un principe ;
    une source insuffisante touche le sujet sans établir le résultat : aucune des deux
    ne compte comme preuve.
    """
    from app.schemas.evidence import CriterePreuve, EvaluationPreuves

    directes = [s for s in sources if s.directe and s.type in ("support", "contradiction")]
    ecartees = [s for s in sources if s not in directes]
    note_ecart = (
        f" {len(ecartees)} source{'s' if len(ecartees) > 1 else ''} de contexte ou insuffisante"
        f"{'s' if len(ecartees) > 1 else ''} {'ont été écartées' if len(ecartees) > 1 else 'a été écartée'} : "
        "expliquer un principe ou mesurer un autre cas ne prouve pas ce résultat."
        if ecartees
        else ""
    )

    criteres: list[CriterePreuve] = []
    s_id = directes[0] if directes else None
    criteres.append(CriterePreuve(
        cle="source",
        libelle="Source identifiable",
        documente=s_id is not None,
        source_id=s_id.id if s_id else None,
        extrait=s_id.extraits[0] if s_id else None,
        explication=(
            f"« {s_id.titre} » ({s_id.editeur}) mesure directement le résultat annoncé."
            if s_id
            else "Aucune source ne mesure directement ce résultat." + note_ecart
        ),
    ))
    for cle, libelle, absent in (
        ("methode", "Méthode expliquée", "Aucune source directe ne décrit comment le résultat a été mesuré."),
        ("portee", "Portée précisée", "Aucune source directe ne délimite où, quand et sur combien de cas le résultat vaut."),
    ):
        s = next((x for x in directes if getattr(x, cle)), None)
        criteres.append(CriterePreuve(
            cle=cle,  # type: ignore[arg-type]
            libelle=libelle,
            documente=s is not None,
            source_id=s.id if s else None,
            extrait=getattr(s, cle) if s else None,
            explication=f"Établi par « {s.titre} »." if s else absent,
        ))

    score = sum(c.documente for c in criteres)
    favorables = [s for s in directes if s.type == "support"]
    contraires = [s for s in directes if s.type == "contradiction"]
    if not directes:
        statut, statut_libelle = "non_verifiee", "Promesse non vérifiée"
    elif favorables and contraires:
        statut, statut_libelle = "contestee", "Preuves contradictoires"
    elif contraires:
        statut, statut_libelle = "contredite", "Contredite par les mesures"
    elif score == len(CRITERES):
        statut, statut_libelle = "etayee", "Étayée par des mesures documentées"
    else:
        statut, statut_libelle = "partiellement_etayee", "Partiellement étayée"

    return EvaluationPreuves(
        score=score,
        total=len(CRITERES),
        libelle=f"{score}/{len(CRITERES)} {_accord(score)}",
        criteres=criteres,
        statut=statut,  # type: ignore[arg-type]
        statut_libelle=statut_libelle,
        sources_directes=len(directes),
        sources_ecartees=len(ecartees),
    )


def synthetiser(evaluations: list[EvaluationDocumentaire]) -> Synthese:
    n = len(evaluations)
    documentes = sum(e.score for e in evaluations)
    possibles = n * len(CRITERES)
    if n == 0:
        libelle = "Aucune affirmation factuelle vérifiable n’a été extraite du texte."
    else:
        libelle = (
            f"{documentes}/{possibles} {_accord(documentes)} "
            f"sur {n} affirmation{'s' if n > 1 else ''}"
        )
    return Synthese(affirmations=n, elements_documentes=documentes, elements_possibles=possibles, libelle=libelle)
