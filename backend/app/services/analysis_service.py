"""Assemble le rapport du Truth Scanner : sortie de Groq → extraits vérifiés → confrontation
aux sources → score.

Garde-fous sur ce que le modèle écrit lui-même (énoncés, résumé, points à vérifier) : un
chiffre ou une date absents du texte soumis n'y sont jamais conservés.
"""

import re

from app.schemas.analysis import (
    Affirmation,
    AnalyseLlm,
    AnalyzeRequest,
    AnalyzeResponse,
    AVerifier,
    Controle,
    Degradation,
    ModeAnalyse,
    ReferenceBiblio,
    Repli,
)
from app.services import (
    claim_extractor, contenus, evidence_service, fiabilite, incertitudes, math_engine, quantites, sources, verification,
)
from app.services.verification import Verificateur

MODELE_REGLES = "règles locales"


def construire_rapport(
    demande: AnalyzeRequest,
    llm: AnalyseLlm,
    modele: str,
    duree_ms: int,
    mode: ModeAnalyse = "ia",
    repli: Repli | None = None,
    verificateur: Verificateur | None = None,
    extraction_en_cache: bool = False,
) -> AnalyzeResponse:
    texte = demande.texte
    rejets: list[str] = []
    nombres_du_texte = quantites.nombres_de(texte)

    affirmations: list[Affirmation] = []
    termes: dict[int, list[str]] = {}
    for brute in llm.affirmations:
        passage = claim_extractor.localiser(brute.extrait, texte)
        if passage is None:
            rejets.append(f"Affirmation « {brute.enonce} » écartée : son extrait est introuvable dans le texte.")
            continue
        if any(a.passage.debut == passage.debut and a.passage.fin == passage.fin for a in affirmations):
            continue
        enonce = brute.enonce.strip()
        inventes = quantites.nombres_de(enonce) - quantites.nombres_de(passage.texte) if mode == "ia" else set()
        if inventes or not enonce:
            # La reformulation du modèle change une valeur : on montre le passage exact à la place.
            if inventes:
                rejets.append(f"Reformulation « {enonce} » écartée : elle contient une valeur absente du passage cité.")
            enonce = passage.texte
        affirmations.append(Affirmation(
            id=len(affirmations) + 1,
            enonce=enonce,
            passage=passage,
            evaluation=math_engine.evaluer(brute, passage, texte),
            type=brute.type,
            termes=brute.termes,
        ))
        termes[len(affirmations)] = brute.termes

    formulations = claim_extractor.extraire_formulations(llm, texte, rejets)
    incoherences = claim_extractor.extraire_incoherences(llm, texte, rejets)
    preuves = evidence_service.rattacher([(a.id, f"{a.passage.texte} {a.enonce}") for a in affirmations], demande.fiche_id)

    # Confrontation aux sources : publications citées (DOI, adresse d'article, référence sans DOI →
    # notice Crossref), contenu des articles (résumé, texte intégral en accès libre) et dossiers du
    # musée rattachés.
    resolues = sources.resoudre(texte)
    lus = {r.doi: contenus.consulter(r.doi, m) for r, m in resolues if r.statut == "resolue"}
    ctx = verification.Contexte(texte=texte, references=[r for r, _ in resolues], rattachements=preuves, mode=mode,
                                verificateur=verificateur, rejets=rejets, contenus=lus, termes=termes)
    affirmations, bilan, refs = verification.verifier(ctx, affirmations)
    degradations = degradations_de(mode, repli, refs, ctx.incidents)
    fiab = fiabilite.evaluer(texte, affirmations, formulations, incoherences, mode, degradations)
    points_incertains, verifie = incertitudes.construire(affirmations, refs, degradations, fiab)
    a_verifier = []
    for v in llm.a_verifier:
        if not v.element.strip():
            continue
        if mode == "ia" and quantites.nombres_de(f"{v.element} {v.raison}") - nombres_du_texte:
            rejets.append(f"Point à vérifier « {v.element.strip()} » écarté : il cite une valeur absente du texte.")
            continue
        a_verifier.append(AVerifier(element=v.element.strip(), raison=v.raison.strip()))
    return AnalyzeResponse(
        titre=demande.titre,
        texte=texte,
        resume=_resume_fidele(llm.resume, nombres_du_texte, rejets) if mode == "ia" else llm.resume.strip(),
        affirmations=affirmations,
        entites=claim_extractor.extraire_entites(llm, texte, rejets),
        formulations=formulations,
        incoherences=incoherences,
        a_verifier=a_verifier,
        synthese=math_engine.synthetiser([a.evaluation for a in affirmations]),
        controle=Controle(extraits_rejetes=len(rejets), details=rejets),
        preuves=preuves,
        references=refs,
        verification=bilan,
        sources=sources.bilan(affirmations, refs, preuves),
        modele=modele,
        duree_ms=duree_ms,
        avertissement=math_engine.AVERTISSEMENT,
        mode=mode,
        repli=repli,
        fiabilite=fiab,
        etat="degradee" if degradations else "complete",
        degradations=degradations,
        incertitudes=points_incertains,
        verifie=verifie,
        extraction_en_cache=extraction_en_cache,
    )


# Replis qui tiennent à la configuration ou au choix du visiteur (non passagers).
REPLIS_DURABLES = {"regles_demandees", "ia_desactivee", "ia_non_configuree", "ia_refusee"}


def degradations_de(mode: ModeAnalyse, repli: Repli | None, refs: list[ReferenceBiblio],
                    incidents: list[Degradation]) -> list[Degradation]:
    """Les étapes qui n'ont pas pu être menées. Une panne réseau n'est jamais une contradiction :
    elle rend l'analyse « dégradée », à refaire quand le service répond (transitoire)."""
    res: list[Degradation] = []
    if mode == "regles":
        code = repli.code if repli else "regles"
        res.append(Degradation(
            service="regles", code=code, transitoire=repli is not None and code not in REPLIS_DURABLES,
            message=("Analyse en mode de secours par les règles locales"
                     + (f" ({repli.message.rstrip('. ')})" if repli else "")
                     + " : elles repèrent les phrases, chiffres et références, sans comprendre leur sens."),
        ))
    res += incidents
    for r in refs:
        if r.transitoire:
            res.append(Degradation(
                service="crossref" if r.detection != "adresse" else "editeur", code="registre_injoignable", transitoire=True,
                message=(f"Le registre n’a pas répondu pour {r.cite_comme or r.doi}"
                         + (" : notice reprise provisoirement de la fiche du musée" if r.statut == "resolue" else " : la référence n’est pas vérifiée")
                         + " (panne passagère, jamais tenue pour une erreur du texte)."),
            ))
        if r.statut != "resolue":
            continue
        for c in r.contenus:
            if c.transitoire:
                res.append(Degradation(
                    service=c.origine if c.origine in ("europepmc", "editeur") else "contenu", code="contenu_injoignable", transitoire=True,
                    message=f"{c.libelle} n’a pas répondu pour doi:{r.doi} ({c.message.rstrip('. ')}).",
                ))
        if r.contenus and not any(c.statut == "consulte" for c in r.contenus) and not r.resume and not r.extraits \
                and not any(c.transitoire for c in r.contenus):
            res.append(Degradation(
                service="contenu", code="contenu_inaccessible", transitoire=False,
                message=f"Le contenu de l’article doi:{r.doi} n’est pas accessible (ni résumé, ni texte en accès libre) : "
                        "ses résultats n’ont pas pu être confrontés au texte.",
            ))
    vus: set[tuple[str, str, str]] = set()
    uniques = []
    for d in res:
        cle = (d.service, d.code, d.message)
        if cle not in vus:
            vus.add(cle)
            uniques.append(d)
    return uniques


def _resume_fidele(resume: str, nombres_du_texte: set[float], rejets: list[str]) -> str:
    """Le résumé du modèle, sans les phrases qui avancent un chiffre ou une date absents du texte."""
    gardees = []
    for phrase in re.split(r"(?<=[.!?])\s+", resume.strip()):
        if phrase and quantites.nombres_de(phrase) - nombres_du_texte:
            rejets.append(f"Phrase du résumé écartée : « {phrase} » cite une valeur absente du texte.")
            continue
        gardees.append(phrase)
    return " ".join(gardees).strip()
