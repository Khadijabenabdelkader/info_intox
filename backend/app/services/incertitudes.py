"""« Ce qui reste incertain » et « ce qui a été vérifié », construits à partir des résultats réels
de l'analyse de CE texte (moteur 4) — jamais à partir d'avertissements génériques.

Chaque point dit : l'affirmation concernée, son statut, la raison, la source ou le service en
cause, et ce qui permettrait de trancher. Les points « importants » d'abord : affirmations
centrales (résultat, valeur chiffrée), pannes et plafonds qui limitent le score.
"""

from app.schemas.analysis import (
    Affirmation,
    Degradation,
    Fiabilite,
    PointIncertain,
    ReferenceBiblio,
)

STATUTS = {
    "confirmee": "Confirmée",
    "partiellement_confirmee": "Partiellement confirmée",
    "contredite": "Contredite",
    "non_verifiable": "Non vérifiée",
    "source_insuffisante": "Source insuffisante",
}
SERVICES = {
    "ia": "IA (Groq)", "ia_verification": "Vérificateur de l’IA (Groq)", "crossref": "Registre Crossref",
    "europepmc": "Europe PMC", "editeur": "Page de l’éditeur", "contenu": "Contenu de l’article", "regles": "Règles locales",
}
_BIBLIO = {"doi", "annee_publication", "revue", "volume", "numero", "article", "auteurs", "titre", "statut_publication"}


def _libelle_ref(r: ReferenceBiblio) -> str:
    if r.statut == "resolue" and r.titre:
        return f"« {r.titre} » (doi:{r.doi})"
    return r.cite_comme or (f"doi:{r.doi}" if r.detection == "doi" else r.doi)


def _sources_de(a: Affirmation, refs: list[ReferenceBiblio]) -> str | None:
    v = a.verification
    if v is None or not v.sources:
        return None
    noms = []
    for sid in v.sources:
        r = next((x for x in refs if f"doi:{x.doi}" == sid), None)
        noms.append(_libelle_ref(r) if r else ("dossier du musée" if sid.startswith("catalogue:") else sid))
    return ", ".join(dict.fromkeys(noms))


def _ouverts(a: Affirmation) -> list[str]:
    v = a.verification
    if v is None:
        return []
    return list(dict.fromkeys(
        p.libelle.lower() + (f" ({p.valeur_texte})" if p.valeur_texte and p.aspect != "contenu" else "")
        for p in v.points if p.statut in ("non_verifiable", "source_insuffisante") and p.aspect not in _BIBLIO))


def construire(affirmations: list[Affirmation], refs: list[ReferenceBiblio], degradations: list[Degradation],
               fiabilite: Fiabilite | None) -> tuple[list[PointIncertain], list[str]]:
    points: list[PointIncertain] = []

    # 1. Étapes de l'analyse qui n'ont pas pu être menées.
    for d in degradations:
        if d.service == "regles":
            points.append(PointIncertain(
                categorie="mode_secours", importance="importante", statut="Mode de secours", service=SERVICES["regles"],
                raison=d.message,
                pour_verifier="Relancer l’analyse quand l’IA est disponible : elle comprend le sens des phrases et peut les confronter au texte des articles."
                if d.transitoire else "Analyser le texte avec l’IA (mode complet) pour que le sens des affirmations soit confronté aux sources."))
        elif d.service == "contenu":
            continue  # détaillé référence par référence ci-dessous
        else:
            points.append(PointIncertain(
                categorie="panne_externe", importance="importante", statut="Service indisponible",
                service=SERVICES.get(d.service, d.service), raison=d.message,
                pour_verifier="Relancer l’analyse un peu plus tard : elle sera refaite automatiquement, sans réutiliser ce résultat incomplet."
                if d.transitoire else "Ce service n’est pas utilisable sur ce serveur : la vérification correspondante reste à faire à la main."))

    # 2. Affirmations qui ne sont pas (entièrement) établies.
    for a in affirmations:
        v = a.verification
        if v is None:
            continue
        centrale = bool(v.centrale)
        imp = "importante" if centrale else "secondaire"
        if v.portee == "non_factuelle":
            points.append(PointIncertain(
                categorie="opinion", importance="secondaire", affirmation_id=a.id, affirmation=a.enonce,
                statut="Opinion", raison=v.justification,
                pour_verifier="Distinguer ce jugement des faits : il ne peut être ni confirmé ni contredit par une source."))
            continue
        st = v.statut_scientifique if v.portee != "bibliographique" else v.statut_bibliographique
        st = st or v.statut
        sources = _sources_de(a, refs)
        if a.type == "extrapolation" and st in ("partiellement_confirmee", "non_verifiable", "source_insuffisante"):
            points.append(PointIncertain(
                categorie="extrapolation", importance="importante", affirmation_id=a.id, affirmation=a.enonce,
                statut=STATUTS.get(st, st), service=sources,
                raison="Conclusion qui va au-delà de ce qui a été observé : " + v.justification,
                pour_verifier="Une étude qui observe la généralisation elle-même (plusieurs cas, conditions variées), et pas un seul cas."))
            continue
        if st == "partiellement_confirmee":
            reste = _ouverts(a)
            points.append(PointIncertain(
                categorie="partielle", importance=imp, affirmation_id=a.id, affirmation=a.enonce, statut=STATUTS[st],
                service=sources, raison=v.justification,
                pour_verifier=("Retrouver dans l’article " + ", ".join(reste) + "." if reste
                               else "Retrouver dans l’article le passage qui établit la partie non confirmée.")))
        elif st == "source_insuffisante":
            points.append(PointIncertain(
                categorie="source_insuffisante", importance=imp, affirmation_id=a.id, affirmation=a.enonce, statut=STATUTS[st],
                service=sources, raison=v.justification,
                pour_verifier="Une source qui mesure directement ce résultat, dans les conditions annoncées."))
        elif st == "non_verifiable":
            if v.sources:
                besoin = "Lire le texte intégral de l’article cité pour y chercher ce point, ou citer une source qui le traite."
            else:
                besoin = "Une source identifiable (étude avec DOI, organisme, article) qui traite précisément de ce point."
            points.append(PointIncertain(
                categorie="non_verifiee", importance=imp, affirmation_id=a.id, affirmation=a.enonce, statut=STATUTS[st],
                service=sources, raison=v.justification, pour_verifier=besoin))

    # 3. Références : non identifiées, sans rapport, contenu inaccessible, notice incomplète.
    for r in refs:
        nom = _libelle_ref(r)
        if r.statut == "inaccessible" and not r.transitoire:
            points.append(PointIncertain(
                categorie="source_inaccessible", importance="secondaire", statut="Source non consultée", service=nom,
                raison=r.identification or r.message,
                pour_verifier="Consulter la publication par un autre moyen (bibliothèque, site de l’éditeur)."))
        elif r.statut == "non_identifiee":
            points.append(PointIncertain(
                categorie="reference_non_identifiee", importance="secondaire", statut="Référence non identifiée", service=nom,
                raison=r.identification or r.message,
                pour_verifier="Le DOI ou la référence complète (auteurs, revue, année, titre) de la publication citée."))
        if r.statut != "resolue":
            continue
        consulte = any(c.statut == "consulte" for c in r.contenus) or bool(r.resume) or bool(r.extraits)
        if not consulte:
            motif = "; ".join(dict.fromkeys(c.message for c in r.contenus if c.statut != "consulte")) or \
                "aucun résumé ni texte en accès libre n’a pu être lu"
            points.append(PointIncertain(
                categorie="contenu_inaccessible", importance="importante", statut="Contenu non consulté", service=nom,
                raison=f"La publication existe, mais son contenu n’a pas pu être lu : {motif}. Les affirmations qui s’y rapportent restent non vérifiées.",
                pour_verifier="Lire l’article (accès éditeur, bibliothèque) pour confronter les résultats annoncés à son texte."))
        elif r.pertinente is False:
            points.append(PointIncertain(
                categorie="reference_non_pertinente", importance="importante", statut="Référence valide, sans preuve trouvée",
                service=nom,
                raison="Le DOI existe et la notice a été vérifiée, mais aucun passage de l’article consulté ne confirme ni ne contredit "
                       "une affirmation du texte : la référence n’apporte aucun point au score.",
                pour_verifier="Vérifier que l’article cité porte bien sur ce que le texte lui attribue (lecture du texte intégral)."))
        manque = [n for n, x in (("auteurs", r.auteurs), ("année", r.annee_publication), ("revue", r.revue), ("titre", r.titre)) if not x]
        if manque:
            points.append(PointIncertain(
                categorie="metadonnees_incompletes", importance="secondaire", statut="Notice incomplète", service=nom,
                raison=f"La notice du registre ne précise pas : {', '.join(manque)}. Ces éléments de la référence ne sont pas vérifiés.",
                pour_verifier="Comparer la référence à la page officielle de l’article."))

    # 4. Plafonds qui limitent le score.
    if fiabilite and fiabilite.decomposition:
        for x in fiabilite.decomposition.plafonds:
            points.append(PointIncertain(
                categorie="plafond", importance="importante", statut=f"Score plafonné à {round(x.valeur * 100)} %",
                raison=x.motif[:1].upper() + x.motif[1:] + ".",
                pour_verifier="Lever la cause indiquée : confirmer par une source les affirmations centrales, ou corriger l’erreur relevée."))

    points.sort(key=lambda p: (p.importance != "importante", p.affirmation_id is None, p.affirmation_id or 0))

    verifie: list[str] = []
    for a in affirmations:
        v = a.verification
        if v is None:
            continue
        st = v.statut_scientifique if v.portee not in ("bibliographique",) else v.statut_bibliographique
        if (st or v.statut) == "confirmee":
            preuve = next((p.preuve for p in v.points if p.statut == "confirmee" and p.preuve), None)
            verifie.append(f"« {a.enonce} » — confirmé" + (f" par {preuve.reference}" if preuve else "") + ".")
        elif v.statut == "contredite":
            verifie.append(f"« {a.enonce} » — contredit par la source : {v.justification}")
    return points, verifie
