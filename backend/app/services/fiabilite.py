"""Fiabilité documentaire : la formule unique, quel que soit le mode d'analyse (moteur 4).

Le LLM (ou les règles locales) propose des indices ; le serveur les contrôle ; cette formule
dispose du score. L'IA ne choisit jamais un chiffre.

Chaque axe i suit une loi Beta(α_i, β_i), a priori Beta(1, 1) :
    α_i = 1 + Σ poids des observations « pour »,  β_i = 1 + Σ poids des observations « contre ».
Score brut = Σ poids_i · α_i / (α_i + β_i)  /  Σ poids_i       (moyenne a posteriori pondérée)
Score final = min(score brut, plafond le plus bas qui s'applique), borné à [0, 1].

Le score estime la documentation du texte et sa concordance avec les sources réellement
consultées, jamais la vérité d'un fait.

Règles du moteur 4 (methode.json) :
- Un axe sans indice reste Beta(1, 1) = 50 % : c'est l'absence d'information. L'absence d'un
  défaut (aucun mot sensationnaliste, aucune contradiction repérée) n'est PAS comptée « pour » :
  ne pas crier n'est pas une preuve. Les axes de forme ne peuvent donc que baisser le score.
- « Méthode » et « portée » ne s'évaluent que pour les affirmations qui avancent un résultat, une
  valeur ou un fait (pas pour une date, un lieu, une méthode, une référence ou une opinion, pour
  lesquels la question est sans objet). Un même passage ne documente un critère qu'une fois.
- Une opinion n'est pas une affirmation factuelle : elle n'entre dans aucun axe documentaire.
- Vérification, deux axes distincts, présents seulement si une source a été consultée :
  · « references » : chaque élément bibliographique d'une même référence compte une fois ;
    erroné −2 toujours ; conforme +1 SEULEMENT si l'article a établi (confirmé ou contredit) au
    moins une affirmation sur le contenu : un DOI valide sans rapport avec le texte n'apporte rien ;
  · « preuves » : une observation par affirmation scientifique — confirmée +1, partielle +½,
    contredite −1 (−2 si une valeur est fausse). Non vérifiable : ni pour ni contre.
- Plafonds (une absence de preuve ne passe jamais pour une preuve) :
  · toute contradiction : ≤ 60 % ;
  · résultat principal contredit, ou contenu autant ou davantage contredit que confirmé : ≤ 40 % ;
  · aucune affirmation scientifique confirmée, affirmation centrale non vérifiée, couverture
    insuffisante ou analyse dégradée : ≤ 64 % (« Bien documenté » impossible).
- Aucun minimum n'est garanti (le plancher de 50 % du moteur 3.1 est supprimé).
- La catégorie se lit sur le pourcentage affiché : un même pourcentage donne toujours la même
  catégorie, quel que soit l'arrondi.
- La fourchette d'incertitude (90 %) est calculée sur le score brut, puis bornée par le même
  plafond : elle ne promet jamais un score que les règles interdisent.
"""

import math

from app.config.methode import METHODE, TEXTES
from app.schemas.analysis import (
    Affirmation,
    Axe,
    Decomposition,
    Degradation,
    Fiabilite,
    Formulation,
    Incertitude,
    Incoherence,
    ModeAnalyse,
    Observation,
    Passage,
    PlafondApplique,
)
from app.services import regles

VERIF = METHODE["verification"]
SANS_METHODE_PORTEE = set(VERIF["types_sans_methode_portee"])
NON_FACTUELS = set(VERIF["types_non_factuels"])
_VALEURS = {"annee_publication", "volume", "numero", "article", "periode", "date", "pourcentage",
            "temperature", "duree", "quantite", "nombre"}
_BIBLIO = {"doi", "annee_publication", "revue", "volume", "numero", "article", "auteurs", "titre", "statut_publication"}
_ETABLI = ("confirmee", "partiellement_confirmee", "contredite")


def _chevauche(p: Passage, autres: list[Passage]) -> bool:
    return any(p.debut < a.fin and a.debut < p.fin for a in autres)


def observations(
    texte: str,
    affirmations: list[Affirmation],
    formulations: list[Formulation],
    incoherences: list[Incoherence],
    mode: ModeAnalyse,
) -> dict[str, list[Observation]]:
    d = regles.detecter(texte)
    obs: dict[str, list[Observation]] = {a["cle"]: [] for a in METHODE["axes"]}

    vus: dict[str, set[tuple[int, int]]] = {"source": set(), "methode": set(), "portee": set()}
    for aff in affirmations:
        type_ = aff.type or "fait"
        if type_ in NON_FACTUELS:
            continue  # une opinion ne se documente pas : ni pour ni contre
        for c in aff.evaluation.criteres:
            if c.neutre:
                continue
            if c.cle in ("methode", "portee") and type_ in SANS_METHODE_PORTEE:
                continue
            # Un même passage ne documente un critère qu'une fois, quel que soit le nombre
            # d'affirmations qui s'y rattachent.
            if c.documente and c.passage is not None:
                cle = (c.passage.debut, c.passage.fin)
                if cle in vus[c.cle]:
                    continue
                vus[c.cle].add(cle)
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
    obs["pression"] = [
        Observation(sens="contre", passage=p, explication=TEXTES["pression_mot"], origine="regles") for p in d.pression
    ]
    for inc in incoherences:
        obs["coherence"].append(Observation(
            sens="contre", passage=inc.passages[0] if inc.passages else None, explication=inc.description, origine=mode
        ))
    return obs


def arrondi_pourcent(x: float) -> int:
    """Arrondi au plus proche, demi vers le haut (comme Math.round en JavaScript)."""
    return math.floor(x * 100 + 0.5)


def _seuil(cle: str) -> int:
    return arrondi_pourcent(METHODE["seuils"][cle])


def categorie_pourcent(pourcentage: int) -> str:
    """Catégorie du pourcentage affiché : la seule règle (65 % et plus, 40 % et moins)."""
    if pourcentage >= _seuil("bien_documente"):
        return "bien_documente"
    if pourcentage <= _seuil("peu_documente"):
        return "peu_documente"
    return "a_verifier"


def categorie(score: float) -> str:
    return categorie_pourcent(arrondi_pourcent(score))


def _nature(a: Affirmation) -> str | None:
    v = a.verification
    if v is None:
        return None
    if v.portee:
        return v.portee
    # Analyses du moteur 2 : déduite des points.
    return "bibliographique" if v.type in ("reference", "identite") else "scientifique"


def _statut_scientifique(a: Affirmation) -> str | None:
    v = a.verification
    if v is None or _nature(a) in ("bibliographique", "non_factuelle"):
        return None
    if v.statut_scientifique:
        return v.statut_scientifique
    return v.statut


def sources_pertinentes(affirmations: list[Affirmation]) -> set[str]:
    """Sources (doi:…, catalogue:…) qui ont réellement établi — confirmé, en partie ou contredit —
    au moins une affirmation sur le contenu, par un passage de leur texte."""
    res: set[str] = set()
    for a in affirmations:
        v = a.verification
        if v is None or _statut_scientifique(a) is None:
            continue
        for p in v.points:
            if p.preuve and p.aspect not in _BIBLIO and p.statut in _ETABLI:
                res.add(p.preuve.source_id)
    return res


def observations_references(affirmations: list[Affirmation], pertinentes: set[str] | None = None) -> list[Observation]:
    """Un élément bibliographique d'une même référence ne compte qu'une fois. Un élément conforme ne
    compte que si la source est pertinente ; un élément erroné compte toujours."""
    pertinentes = sources_pertinentes(affirmations) if pertinentes is None else pertinentes
    obs: list[Observation] = []
    vus: set[tuple[str, str]] = set()
    for a in affirmations:
        v = a.verification
        if v is None:
            continue
        for p in v.points:
            # Contrôles de la notice uniquement (le jugement de l'IA sur une affirmation bibliographique
            # répète ces contrôles : il n'est pas compté une seconde fois).
            if p.aspect not in _BIBLIO or p.statut not in ("confirmee", "contredite"):
                continue
            sid = p.preuve.source_id if p.preuve else ""
            if p.statut == "confirmee" and sid not in pertinentes:
                continue
            cle = (sid or str(p.passage.debut if p.passage else a.id), p.aspect)
            if cle in vus:
                continue
            vus.add(cle)
            obs.append(Observation(
                sens="pour" if p.statut == "confirmee" else "contre", passage=p.passage or a.passage,
                explication=f"{p.libelle} : {p.explication}", origine=p.origine,
                poids=1.0 if p.statut == "confirmee" else VERIF["contradiction_reference"],
            ))
    return obs


def observations_preuves(affirmations: list[Affirmation]) -> list[Observation]:
    """Une observation par affirmation scientifique confrontée (jamais une par source)."""
    obs: list[Observation] = []
    for a in affirmations:
        st = _statut_scientifique(a)
        v = a.verification
        if st is None or v is None:
            continue
        if st == "confirmee":
            obs.append(Observation(sens="pour", passage=a.passage, explication=v.justification, origine="regles"))
        elif st == "partiellement_confirmee":
            obs.append(Observation(sens="pour", passage=a.passage, explication=v.justification, origine="regles",
                                   poids=VERIF["partielle"]))
        elif st == "contredite":
            valeur = any(p.statut == "contredite" and p.aspect in _VALEURS - _BIBLIO for p in v.points)
            obs.append(Observation(sens="contre", passage=a.passage, explication=v.justification, origine="regles",
                                   poids=VERIF["contradiction_valeur"] if valeur else VERIF["contradiction"]))
    return obs


def decomposer(affirmations: list[Affirmation]) -> Decomposition:
    d = Decomposition()
    vus: set[tuple[str, str]] = set()
    for a in affirmations:
        v = a.verification
        if v is None:
            continue
        for p in v.points:
            if p.aspect not in _BIBLIO:
                continue
            cle = ((p.preuve.source_id if p.preuve else "") or str(p.passage.debut if p.passage else a.id), p.aspect)
            if cle in vus:
                continue
            vus.add(cle)
            if p.statut == "confirmee":
                d.references_confirmees += 1
            elif p.statut == "contredite":
                d.references_contredites += 1
            else:
                d.references_non_verifiees += 1
        st = _statut_scientifique(a)
        if st is None:
            continue
        d.scientifiques += 1
        if st == "confirmee":
            d.scientifiques_confirmees += 1
        elif st == "partiellement_confirmee":
            d.scientifiques_partielles += 1
        elif st == "contredite":
            d.scientifiques_contredites += 1
        else:
            d.scientifiques_non_verifiees += 1
            if v.centrale:
                d.centrales_non_verifiees += 1
    if d.scientifiques:
        d.couverture = (d.scientifiques - d.scientifiques_non_verifiees) / d.scientifiques
    return d


def _pl(n: int, mot: str, pluriel: str | None = None) -> str:
    return f"{n} {mot if n <= 1 else (pluriel or mot + 's')}"


def plafonds(d: Decomposition, affirmations: list[Affirmation], degradations: list[Degradation] | None = None,
             mode: ModeAnalyse = "ia") -> list[PlafondApplique]:
    """Les plafonds que la vérification impose, du plus bas au plus haut."""
    res: list[PlafondApplique] = []
    contredites = sum(1 for a in affirmations if a.verification and a.verification.statut == "contredite")
    appuis = d.scientifiques_confirmees + d.scientifiques_partielles
    centrales = [a for a in affirmations if a.verification and a.verification.centrale and _statut_scientifique(a) == "contredite"]
    if centrales:
        res.append(PlafondApplique(valeur=VERIF["plafond_contradiction_centrale"], motif=(
            f"{_pl(len(centrales), 'affirmation centrale', 'affirmations centrales')} (résultat ou valeur chiffrée) "
            f"{'sont contredites' if len(centrales) > 1 else 'est contredite'} par la source : le cœur du texte est faux")))
    if d.scientifiques_contredites and d.scientifiques_contredites >= appuis:
        res.append(PlafondApplique(valeur=VERIF["plafond_contradiction_majeure"], motif=(
            "le contenu scientifique est autant ou davantage contredit que confirmé par les sources "
            f"({d.scientifiques_contredites} contredite{'s' if d.scientifiques_contredites > 1 else ''}, "
            f"{appuis} confirmée{'s' if appuis > 1 else ''})")))
    if contredites:
        res.append(PlafondApplique(valeur=VERIF["plafond_contradiction"], motif=(
            f"{_pl(contredites, 'affirmation')} contredite{'s' if contredites > 1 else ''} par les sources : "
            "un texte qui contient une erreur avérée ne peut pas être classé « Bien documenté »")))
    manque = []
    if not appuis:
        manque.append("aucune affirmation scientifique n’a été confirmée par une source (une référence valide ne suffit pas)")
    if d.centrales_non_verifiees:
        n = d.centrales_non_verifiees
        manque.append(f"{_pl(n, 'affirmation centrale', 'affirmations centrales')} (résultat ou valeur chiffrée) "
                      f"n’{'ont' if n > 1 else 'a'} pas pu être vérifiée{'s' if n > 1 else ''}")
    if d.couverture is not None and d.couverture < VERIF["couverture_min"] and appuis:
        manque.append(f"seules {round(d.couverture * 100)} % des affirmations scientifiques ont pu être confrontées aux sources")
    if manque:
        res.append(PlafondApplique(valeur=VERIF["plafond_non_verifie"], motif="; ".join(manque)))
    if mode == "regles" or degradations:
        quoi = ["analyse en mode de secours, sans l’IA"] if mode == "regles" else []
        quoi += [x.message.rstrip(". ") for x in degradations or [] if x.service != "regles"]
        res.append(PlafondApplique(valeur=VERIF["plafond_degradee"], motif=(
            "analyse dégradée — " + "; ".join(dict.fromkeys(quoi)) + " : ce n’est pas une vérification scientifique complète")))
    return sorted(res, key=lambda x: x.valeur)


def _pourcent(x: float) -> str:
    return f"{arrondi_pourcent(x)} %"


def raisons(axes: list[Axe], affirmations: list[Affirmation], d: Decomposition, appliques: list[PlafondApplique],
            tous: list[PlafondApplique] | None = None) -> list[str]:
    """Les principales raisons du score, en phrases simples, dans l'ordre d'importance."""
    res: list[str] = []
    contredites = [a.verification for a in affirmations if a.verification and a.verification.statut == "contredite"]
    if contredites:
        details = []
        for v in contredites:
            for p in v.points:
                if p.statut == "contredite":
                    details.append(f"{p.libelle.lower()} : {p.valeur_texte} dans le texte, {p.valeur_source} dans la source"
                                   if p.valeur_texte and p.valeur_source else p.explication.rstrip(". "))
        details = list(dict.fromkeys(details))
        res.append(f"{len(contredites)} affirmation{'s' if len(contredites) > 1 else ''} contredite{'s' if len(contredites) > 1 else ''} "
                   f"par les sources — {'; '.join(details[:3])}.")
    for x in appliques:
        res.append(f"Score plafonné à {_pourcent(x.valeur)} : {x.motif}.")
    # Condition non remplie mais sans effet sur le chiffre (score déjà plus bas) : elle est dite quand même.
    for x in tous or []:
        if x not in appliques and x.valeur in (VERIF["plafond_non_verifie"], VERIF["plafond_degradee"]):
            res.append(f"« Bien documenté » impossible en l’état : {x.motif}.")
    if d.scientifiques:
        appuis = d.scientifiques_confirmees + d.scientifiques_partielles
        res.append(f"Contenu scientifique : {appuis} affirmation{'s' if appuis > 1 else ''} sur {d.scientifiques} "
                   f"confirmée{'s' if appuis > 1 else ''} par l’article"
                   + (f" (dont {d.scientifiques_partielles} partiellement)" if d.scientifiques_partielles else "")
                   + (f", {d.scientifiques_non_verifiees} non vérifiable{'s' if d.scientifiques_non_verifiees > 1 else ''} — ni pour ni contre" if d.scientifiques_non_verifiees else "")
                   + ".")
    if d.references_confirmees or d.references_contredites:
        compte = next((a for a in axes if a.cle == "references"), None)
        res.append(f"Référence bibliographique : {d.references_confirmees} élément{'s' if d.references_confirmees > 1 else ''} conforme{'s' if d.references_confirmees > 1 else ''} à la notice Crossref"
                   + (f", {d.references_contredites} erroné{'s' if d.references_contredites > 1 else ''}" if d.references_contredites else "")
                   + ". Une référence exacte identifie la publication, sans confirmer les résultats qu’on lui attribue"
                   + ("." if compte and any(o.sens == "pour" for o in compte.observations)
                      else " : l’article n’ayant établi aucune affirmation du texte, ces éléments conformes n’apportent aucun point."))
    if not any(a.cle == "preuves" for a in axes):
        res.append("Aucune affirmation n’a pu être confrontée au contenu d’une source : le score ne reflète que la documentation et la forme du texte.")
    forme = [a for a in axes if a.cle not in ("preuves", "references")]
    faibles = sorted((a for a in forme if a.moyenne < 0.5), key=lambda a: a.moyenne)
    if faibles:
        res.append("Point faible de la documentation : " + ", ".join(f"{a.libelle.lower()} ({_pourcent(a.moyenne)})" for a in faibles[:2]) + ".")
    return res


def _borne(x: float) -> float:
    return min(1.0, max(0.0, x))


def _score_brut(axes: list[Axe]) -> tuple[float, float]:
    total = 0.0
    poids = 0.0
    for a in axes:
        total += a.poids * a.moyenne
        poids += a.poids
    return (_borne(total / poids) if poids else 0.0), poids


def incertitude(axes: list[Axe], brut: float, plafond: float | None = None) -> Incertitude:
    """Fourchette à 90 % : variances des lois Beta combinées avec les poids du score (axes supposés
    indépendants), autour du score brut, puis bornée par le plafond appliqué au score."""
    conf = METHODE["incertitude"]
    _, poids = _score_brut(axes)
    variance = 0.0
    for a in axes:
        n = a.alpha + a.beta
        w = a.poids / poids if poids else 0.0
        variance += w * w * ((a.alpha * a.beta) / (n * n * (n + 1)))
    ecart = math.sqrt(variance)
    bas = _borne(brut - conf["z"] * ecart)
    haut = _borne(brut + conf["z"] * ecart)
    if plafond is not None:
        bas, haut = min(bas, plafond), min(haut, plafond)
    return Incertitude(niveau=conf["niveau"], ecart_type=ecart, bas=bas, haut=haut,
                       bas_pourcentage=arrondi_pourcent(bas), haut_pourcentage=arrondi_pourcent(haut),
                       explication=conf["explication"])


def combiner(axes: list[Axe], mode: ModeAnalyse, plafond: float | None = None, motifs: list[str] | None = None,
             decomposition: Decomposition | None = None) -> Fiabilite:
    brut, _ = _score_brut(axes)
    score = brut
    if plafond is not None and score > plafond:
        score = plafond
    else:
        plafond = None  # le score était déjà sous le plafond : rien n'a été coupé
    pourcentage = arrondi_pourcent(score)
    cat = categorie_pourcent(pourcentage)
    return Fiabilite(
        version=METHODE["version"],
        mode=mode,
        axes=axes,
        score=score,
        pourcentage=pourcentage,
        categorie=cat,  # type: ignore[arg-type]
        categorie_libelle=METHODE["categories"][cat],
        avertissement=METHODE["avertissement"],
        plafond=plafond,
        raisons=motifs or [],
        decomposition=decomposition,
        incertitude=incertitude(axes, brut, plafond) if axes else None,
    )


def evaluer(
    texte: str,
    affirmations: list[Affirmation],
    formulations: list[Formulation],
    incoherences: list[Incoherence],
    mode: ModeAnalyse,
    degradations: list[Degradation] | None = None,
) -> Fiabilite:
    obs = observations(texte, affirmations, formulations, incoherences, mode)
    a0 = METHODE["a_priori"]["alpha"]
    b0 = METHODE["a_priori"]["beta"]
    axes: list[Axe] = []
    for definition in METHODE["axes"]:
        liste = obs[definition["cle"]]
        alpha = a0 + sum(o.poids for o in liste if o.sens == "pour")
        beta = b0 + sum(o.poids for o in liste if o.sens == "contre")
        note = None
        if definition["cle"] == "coherence" and mode == "regles":
            note = TEXTES["coherence_non_evaluee"]
        elif not liste:
            note = TEXTES["axe_sans_indice"]
        axes.append(Axe(
            cle=definition["cle"],
            libelle=definition["libelle"],
            question=definition["question"],
            poids=definition["poids"],
            alpha=alpha,
            beta=beta,
            moyenne=alpha / (alpha + beta),
            observations=liste,
            note=note,
        ))

    def axe(cle: str, liste: list[Observation]) -> Axe:
        alpha = a0 + sum(o.poids for o in liste if o.sens == "pour")
        beta = b0 + sum(o.poids for o in liste if o.sens == "contre")
        d = VERIF["axes"][cle]
        return Axe(cle=cle, libelle=d["libelle"], question=d["question"], poids=d["poids"],  # type: ignore[arg-type]
                   alpha=alpha, beta=beta, moyenne=alpha / (alpha + beta), observations=liste, note=d["explication"])

    refs = observations_references(affirmations)
    if refs:
        axes.append(axe("references", refs))
    preuves = observations_preuves(affirmations)
    if preuves:
        axes.append(axe("preuves", preuves))
    d = decomposer(affirmations)
    tous = plafonds(d, affirmations, degradations, mode)
    brut, _ = _score_brut(axes)
    # Seuls les plafonds qui coupent réellement le score sont annoncés comme appliqués.
    appliques = [x for x in tous if brut > x.valeur]
    d.plafonds = appliques
    plafond = appliques[0].valeur if appliques else None
    return combiner(axes, mode, plafond, raisons(axes, affirmations, d, appliques, tous), d)
