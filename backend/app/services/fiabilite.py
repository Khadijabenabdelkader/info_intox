"""Fiabilité documentaire : la formule unique, quel que soit le mode d'analyse.

Le LLM (ou les règles locales) propose des indices ; cette formule dispose du score.

Chaque axe i suit une loi Beta(α_i, β_i), a priori Beta(1, 1) :
    α_i = 1 + nombre d'observations « pour »,  β_i = 1 + nombre d'observations « contre ».
Score = Σ poids_i · α_i / (α_i + β_i)  /  Σ poids_i       (moyenne a posteriori pondérée)

Le score estime la documentation et la forme du texte, jamais la vérité d'un fait.
Un axe sans aucun indice reste Beta(1, 1), soit 50 % : c'est l'absence d'information, pas une mesure.
"""

import math

from app.config.methode import METHODE, REGLES, TEXTES
from app.schemas.analysis import (
    Affirmation,
    Axe,
    Fiabilite,
    Formulation,
    Incoherence,
    ModeAnalyse,
    Observation,
    Passage,
)
from app.services import regles


def _chevauche(p: Passage, autres: list[Passage]) -> bool:
    return any(p.debut < a.fin and a.debut < p.fin for a in autres)


def _absences(d: regles.Detections, explication: str) -> list[Observation]:
    """Faute d'indice « contre », chaque phrase assez longue compte « pour » (au plus absence_max)."""
    phrases = [p for p in d.phrases if regles.nombre_de_mots(p.texte) >= REGLES["phrase_mots_min"]]
    return [
        Observation(sens="pour", passage=p, explication=explication, origine="regles")
        for p in phrases[: REGLES["absence_max"]]
    ]


def observations(
    texte: str,
    affirmations: list[Affirmation],
    formulations: list[Formulation],
    incoherences: list[Incoherence],
    mode: ModeAnalyse,
) -> dict[str, list[Observation]]:
    d = regles.detecter(texte)
    obs: dict[str, list[Observation]] = {a["cle"]: [] for a in METHODE["axes"]}

    for aff in affirmations:
        for c in aff.evaluation.criteres:
            obs[c.cle].append(Observation(
                sens="pour" if c.documente else "contre",
                passage=c.passage,
                explication=c.explication,
                origine=mode,
            ))

    obs["ton"] = [Observation(sens="contre", passage=p, explication=e, origine="regles") for p, e in d.ton]
    if mode == "ia":
        deja = [p for p, _ in d.ton] + d.pression
        for f in formulations:
            if f.type == "sensationnalisme" and not _chevauche(f.passage, deja):
                deja.append(f.passage)
                obs["ton"].append(Observation(
                    sens="contre", passage=f.passage, explication=f.explication or TEXTES["ton_ia"], origine="ia"
                ))
    if not obs["ton"]:
        obs["ton"] = _absences(d, TEXTES["ton_absence"])

    obs["pression"] = [
        Observation(sens="contre", passage=p, explication=TEXTES["pression_mot"], origine="regles") for p in d.pression
    ] or _absences(d, TEXTES["pression_absence"])

    for inc in incoherences:
        obs["coherence"].append(Observation(
            sens="contre", passage=inc.passages[0] if inc.passages else None, explication=inc.description, origine=mode
        ))
    if mode == "ia" and affirmations and not incoherences:
        obs["coherence"].append(Observation(sens="pour", explication=TEXTES["coherence_ia_absence"], origine="ia"))
    return obs


def arrondi_pourcent(x: float) -> int:
    """Arrondi au plus proche, demi vers le haut (comme Math.round en JavaScript)."""
    return math.floor(x * 100 + 0.5)


def categorie(score: float) -> str:
    s = METHODE["seuils"]
    if score >= s["bien_documente"]:
        return "bien_documente"
    if score <= s["peu_documente"]:
        return "peu_documente"
    return "a_verifier"


def combiner(axes: list[Axe], mode: ModeAnalyse) -> Fiabilite:
    total = 0.0
    poids = 0.0
    for a in axes:
        total += a.poids * a.moyenne
        poids += a.poids
    score = total / poids if poids else 0.0
    cat = categorie(score)
    return Fiabilite(
        version=METHODE["version"],
        mode=mode,
        axes=axes,
        score=score,
        pourcentage=arrondi_pourcent(score),
        categorie=cat,  # type: ignore[arg-type]
        categorie_libelle=METHODE["categories"][cat],
        avertissement=METHODE["avertissement"],
    )


def evaluer(
    texte: str,
    affirmations: list[Affirmation],
    formulations: list[Formulation],
    incoherences: list[Incoherence],
    mode: ModeAnalyse,
) -> Fiabilite:
    obs = observations(texte, affirmations, formulations, incoherences, mode)
    a0 = METHODE["a_priori"]["alpha"]
    b0 = METHODE["a_priori"]["beta"]
    axes: list[Axe] = []
    for definition in METHODE["axes"]:
        liste = obs[definition["cle"]]
        alpha = a0 + sum(1 for o in liste if o.sens == "pour")
        beta = b0 + sum(1 for o in liste if o.sens == "contre")
        axes.append(Axe(
            cle=definition["cle"],
            libelle=definition["libelle"],
            question=definition["question"],
            poids=definition["poids"],
            alpha=alpha,
            beta=beta,
            moyenne=alpha / (alpha + beta),
            observations=liste,
            note=TEXTES["coherence_non_evaluee"] if definition["cle"] == "coherence" and mode == "regles" else None,
        ))
    return combiner(axes, mode)
