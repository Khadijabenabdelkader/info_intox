"""Assemble le rapport du Truth Scanner : sortie de Groq → extraits vérifiés → score."""

from app.schemas.analysis import (
    Affirmation,
    AnalyseLlm,
    AnalyzeRequest,
    AnalyzeResponse,
    AVerifier,
    Controle,
    ModeAnalyse,
    Repli,
)
from app.services import claim_extractor, evidence_service, fiabilite, math_engine

MODELE_REGLES = "règles locales"


def construire_rapport(
    demande: AnalyzeRequest,
    llm: AnalyseLlm,
    modele: str,
    duree_ms: int,
    mode: ModeAnalyse = "ia",
    repli: Repli | None = None,
) -> AnalyzeResponse:
    texte = demande.texte
    rejets: list[str] = []

    affirmations: list[Affirmation] = []
    for brute in llm.affirmations:
        passage = claim_extractor.localiser(brute.extrait, texte)
        if passage is None:
            rejets.append(f"Affirmation « {brute.enonce} » écartée : son extrait est introuvable dans le texte.")
            continue
        if any(a.passage.debut == passage.debut and a.passage.fin == passage.fin for a in affirmations):
            continue
        affirmations.append(Affirmation(
            id=len(affirmations) + 1,
            enonce=brute.enonce.strip(),
            passage=passage,
            evaluation=math_engine.evaluer(brute, passage, texte),
        ))

    formulations = claim_extractor.extraire_formulations(llm, texte, rejets)
    incoherences = claim_extractor.extraire_incoherences(llm, texte, rejets)
    return AnalyzeResponse(
        titre=demande.titre,
        texte=texte,
        resume=llm.resume.strip(),
        affirmations=affirmations,
        entites=claim_extractor.extraire_entites(llm, texte, rejets),
        formulations=formulations,
        incoherences=incoherences,
        a_verifier=[
            AVerifier(element=v.element.strip(), raison=v.raison.strip())
            for v in llm.a_verifier
            if v.element.strip()
        ],
        synthese=math_engine.synthetiser([a.evaluation for a in affirmations]),
        controle=Controle(extraits_rejetes=len(rejets), details=rejets),
        preuves=evidence_service.rattacher(
            [(a.id, f"{a.passage.texte} {a.enonce}") for a in affirmations], demande.fiche_id
        ),
        modele=modele,
        duree_ms=duree_ms,
        avertissement=math_engine.AVERTISSEMENT,
        mode=mode,
        repli=repli,
        fiabilite=fiabilite.evaluer(texte, affirmations, formulations, incoherences, mode),
    )
