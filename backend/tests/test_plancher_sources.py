"""Sources réelles et score, moteur 4 (aucun minimum garanti) — tests HORS LIGNE, IA SIMULÉE.

Le moteur 3.1 relevait le score à 50 % dès qu'une source réelle confirmait une affirmation : ce
plancher est supprimé (une confirmation ne compense ni une erreur ni une promesse invérifiable).
Ces tests vérifient que le score suit les résultats structurés : une source pertinente apporte des
points, une source valide mais sans rapport n'en apporte aucun, une contradiction plafonne.

Textes : les trois exemples du Scanner (frontend/src/data/exemplesScanner.ts, lus tels quels,
jamais modifiés) et des scénarios. Notices Crossref, recherches bibliographiques, identifiants
Europe PMC, résumés et textes intégraux : réponses réelles enregistrées (tests/data/crossref,
tests/data/contenus, voir LISEZMOI.txt). Le modèle d'IA est remplacé par des jugements fixes dont
les citations sont des phrases exactes des articles : le serveur les contrôle comme en production.
Ce ne sont PAS des vérifications par la vraie IA : les essais réels sont faits à part.
"""

import re
from pathlib import Path

import pytest

from app.services import sources
from test_verification import (
    EFFECTIFS, EFFICACITE, RESULTAT, SYSTEME, TEXTE_A, TEXTE_C, TEXTE_F, aff, extraction_fluids, ia,
    jugements_fluids, point, sans_ia,
)

FLUIDS = "10.3390/fluids3040068"
NEJM = "10.1056/nejmoa2034577"
EXEMPLES = Path(__file__).parents[2] / "frontend" / "src" / "data" / "exemplesScanner.ts"


def exemples() -> list[dict]:
    """Les exemples du Scanner, lus dans le fichier du frontend (titre, catégorie, texte, source)."""
    ts = EXEMPLES.read_text(encoding="utf-8")
    res = []
    for bloc in re.split(r"\n  \{", ts)[1:]:
        champs = {m.group(1): m.group(3) for m in re.finditer(r"(\w+): ([\"`])(.*?)\2,", bloc, re.S)}
        res.append(champs)
    return res


def montre(nom, r):
    f = r.fiabilite
    print(f"\n== {nom} : {f.pourcentage} % ({f.categorie}) plafond={f.plafond} état={r.etat}")
    for x in f.raisons:
        print("   -", x)
    for s in r.sources:
        print(f"   [{s.type}] {s.statut} {s.identifiant} : {s.bilan}")


def axe(r, cle):
    return next((a for a in r.fiabilite.axes if a.cle == cle), None)


def sans_minimum(r):
    """Aucun minimum : ni dans le score, ni dans la décomposition, ni dans les raisons."""
    f = r.fiabilite
    return f.plancher is None and (f.decomposition is None or f.decomposition.plancher is None) \
        and not any("minimum garanti" in x for x in f.raisons)


# --------------------------------------------------------------------------- les exemples du Scanner


def test_exemples_du_scanner_lus_tels_quels():
    ex = exemples()
    assert [e["titre"] for e in ex] == ["Ventilation nocturne dans un bâtiment scolaire", "Une observation transformée en garantie",
                                        "La façade qui respire"]
    # Seul le premier texte cite une source (DOI). Le lien « source » du troisième est affiché sous la
    # carte, il n'est pas dans le texte analysé : ce texte ne cite aucune publication.
    assert FLUIDS in ex[0]["texte"] and "http" not in ex[2]["texte"] and "10." not in ex[1]["texte"] + ex[2]["texte"]


def test_exemple_1_source_valide_qui_confirme_plusieurs_affirmations():
    texte = exemples()[0]["texte"]
    r, _ = ia(texte, extraction_fluids("2018"), jugements_fluids())
    montre("Exemple 1 (IA simulée)", r)
    f = r.fiabilite
    assert sans_minimum(r) and f.plafond is None and r.etat == "complete"
    assert f.decomposition.scientifiques_confirmees >= 4
    s = next(x for x in r.sources if x.identifiant == FLUIDS)
    assert (s.type, s.statut, s.pertinente) == ("doi", "resolue", True) and s.confirmees >= 4 and s.contredites == 0
    assert any(RESULTAT in p for x in s.affirmations for p in x.preuves)
    # La source pertinente apporte des points : les deux axes de vérification sont au-dessus de 1/2.
    assert axe(r, "preuves").moyenne > 0.75 and axe(r, "references").moyenne > 0.75
    # Le texte n'explique ni la méthode ni les limites : le meilleur texte de démonstration reste
    # « à vérifier » plutôt que d'être déclaré bien documenté par des confirmations seules.
    assert 0.55 <= f.score < 0.65 and f.categorie == "a_verifier"
    # Les statuts réels restent : « deux salles » n'est pas déclaré confirmé.
    assert r.affirmations[2].verification.statut == "partiellement_confirmee"


def test_exemple_1_sans_ia():
    r = sans_ia(exemples()[0]["texte"])
    montre("Exemple 1 (règles locales)", r)
    f = r.fiabilite
    # Les règles confirment la période de mesure (2017) par une phrase exacte du résumé, mais restent
    # une analyse dégradée : jamais « bien documenté ».
    assert sans_minimum(r) and r.etat == "degradee" and f.score <= 0.64 and f.categorie == "a_verifier"
    assert any(d.service == "regles" for d in r.degradations)


@pytest.mark.parametrize("i", [1, 2])
def test_exemples_sans_source_peu_documentes(i):
    r = sans_ia(exemples()[i]["texte"])
    montre(f"Exemple {i + 1}", r)
    assert r.references == []  # aucune publication citée dans le texte
    # Le musée peut rattacher des dossiers au sujet, mais aucun ne confirme ce que le texte affirme.
    assert not any(s.pertinente for s in r.sources) and sans_minimum(r)
    assert r.fiabilite.decomposition.scientifiques_confirmees == 0
    assert axe(r, "preuves") is None and axe(r, "references") is None  # aucune source, aucun point
    assert r.fiabilite.categorie == "peu_documente"


# --------------------------------------------------------------------------- scénarios


TEXTE_UNE = ("INCROYABLE ! Une étude parue en 2015 dans la revue Energy (DOI : 10.3390/fluids3040068) décrit un bâtiment "
             "scolaire refroidi par ventilation naturelle nocturne et refroidissement évaporatif indirect. Ce miracle garantit "
             "100 % de confort partout. Les climatiseurs seront bientôt interdits. Les écoles économiseront des millions. "
             "Les autorités vous le cachent, partagez avant que ce soit censuré !")
FORME = {"formulations": [{"extrait": "Ce miracle garantit 100 % de confort partout", "type": "sensationnalisme", "explication": "Promesse absolue."},
                          {"extrait": "Les autorités vous le cachent", "type": "sensationnalisme", "explication": "Complot."}],
         "incoherences": [{"description": "Une étude sur un bâtiment ne peut garantir un confort partout.",
                           "extraits": ["Ce miracle garantit 100 % de confort partout"]}]}


def _extraction(premier_fait: str) -> dict:
    return {"resume": "Un système de refroidissement.", **FORME, "affirmations": [
        aff("Une étude parue en 2015 dans la revue Energy (DOI : 10.3390/fluids3040068)", "reference", source=True),
        aff(premier_fait, "fait"),
        aff("Ce miracle garantit 100 % de confort partout", "resultat"),
        aff("Les climatiseurs seront bientôt interdits", "fait"),
        aff("Les écoles économiseront des millions", "resultat"),
    ]}


def test_une_seule_affirmation_confirmee_ne_releve_pas_le_score():
    fait = "décrit un bâtiment scolaire refroidi par ventilation naturelle nocturne et refroidissement évaporatif indirect"
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": SYSTEME, "explication": "Même système."},
        {"affirmation_id": 3, "statut": "non_verifiable"}, {"affirmation_id": 5, "statut": "non_verifiable"},
    ]}
    r, _ = ia(TEXTE_UNE, _extraction(fait), jugements)
    montre("Une seule affirmation confirmée", r)
    f = r.fiabilite
    assert f.decomposition.scientifiques_confirmees == 1
    # Plus de minimum à 50 % : la confirmation d'un fait ne compense ni la référence erronée ni les
    # promesses invérifiables ; le score reste celui de la formule, sous la moitié.
    assert sans_minimum(r) and f.score < 0.5 and f.categorie != "bien_documente"
    # La revue citée (Energy) n'est pas celle du DOI (Fluids) : le mot « fluids » contenu dans le DOI
    # lui-même ne vaut pas confirmation de la revue.
    revue = point(r.affirmations[0], "revue")
    assert (revue.statut, revue.valeur_texte, revue.valeur_source) == ("contredite", "Energy", "Fluids")
    # Rien n'est transformé : l'année fausse reste contredite, les promesses restent non vérifiées.
    assert [a.verification.statut for a in r.affirmations] == [
        "contredite", "confirmee", "non_verifiable", "non_verifiable", "non_verifiable"]
    assert f.raisons[0].startswith("1 affirmation contredite") and "2015 dans le texte, 2018 dans la source" in f.raisons[0]


def test_source_existante_sans_rapport_n_apporte_aucun_point():
    texte = TEXTE_UNE.replace("décrit un bâtiment scolaire refroidi par ventilation naturelle nocturne et refroidissement "
                              "évaporatif indirect", "montre que le vaccin BNT162b2 protège contre la Covid-19")
    jugements = {"verifications": [{"affirmation_id": 2, "statut": "non_verifiable",
                                    "explication": "L’article porte sur le refroidissement d’une école, pas sur un vaccin."}]}
    r, _ = ia(texte, _extraction("montre que le vaccin BNT162b2 protège contre la Covid-19"), jugements)
    montre("Source sans rapport", r)
    assert sans_minimum(r) and r.fiabilite.score < 0.5
    s = r.sources[0]
    assert s.statut == "resolue" and not s.pertinente and "aucun bonus" in s.bilan
    assert r.references[0].pertinente is False
    assert r.affirmations[1].verification.statut == "non_verifiable"
    # Le DOI existe et la revue est vérifiable, mais aucun élément conforme n'apporte de point :
    # seules les erreurs de la référence (l'année, la revue) comptent.
    refs = axe(r, "references")
    assert refs is not None and refs.alpha == 1 and refs.beta > 1
    assert any(p.categorie == "reference_non_pertinente" for p in r.incertitudes)


def test_doi_valide_date_incorrecte_erreur_signalee_et_plafond():
    r, _ = ia(TEXTE_A, extraction_fluids("300"), jugements_fluids())
    montre("DOI valide, date incorrecte", r)
    f = r.fiabilite
    assert sans_minimum(r) and f.score <= 0.6 and f.categorie == "a_verifier"
    assert any(p.valeur == 0.6 for p in f.decomposition.plafonds)
    pub = point(r.affirmations[0], "annee_publication")
    assert (pub.statut, pub.valeur_texte, pub.valeur_source) == ("contredite", "300", "2018")
    assert r.affirmations[0].verification.statut == "contredite"
    assert f.raisons[0].startswith("1 affirmation contredite") and "300 dans le texte, 2018 dans la source" in f.raisons[0]
    s = r.sources[0]
    assert s.contredites == 1 and any("2018" in c for x in s.affirmations for c in x.contradictions)


def test_reference_sans_doi_date_incorrecte():
    texte = ("Dans une étude publiée en 2016 dans la revue Fluids, Hilde Breesch, Bart Merema et Alexis Versele ont évalué "
             "le confort d’été dans des salles de cours. Le bâtiment combinait ventilation naturelle nocturne et "
             "refroidissement évaporatif indirect.")
    extraction = {"resume": "Une étude.", "affirmations": [
        aff("Dans une étude publiée en 2016 dans la revue Fluids", "reference", source=True),
        aff("Le bâtiment combinait ventilation naturelle nocturne et refroidissement évaporatif indirect", "fait"),
    ]}
    jugements = {"verifications": [{"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": SYSTEME}]}
    r, _ = ia(texte, extraction, jugements)
    montre("Référence sans DOI, date incorrecte", r)
    ref = r.references[0]
    # Trois auteurs et la revue concordent : la publication est identifiée malgré l'année fausse…
    assert (ref.doi, ref.detection, ref.statut) == (FLUIDS, "reference", "resolue")
    assert "Breesch, Merema, Versele" in ref.identification
    # … et l'année fausse est signalée, pas corrigée en silence ; la contradiction plafonne le score.
    assert point(r.affirmations[0], "annee_publication").statut == "contredite"
    assert sans_minimum(r) and r.fiabilite.score <= 0.6


def test_contradiction_du_resultat_principal():
    extraction = {"resume": "Un essai.", "affirmations": [
        aff("Selon un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("le vaccin BNT162b2 a été efficace à 75 % pour prévenir la Covid-19", "resultat"),
    ]}
    jugements = {"verifications": [{"affirmation_id": 2, "statut": "contredite", "document_id": "D1", "citation": EFFICACITE,
                                    "valeurs": [{"valeur_texte": "75 %", "valeur_source": "95%", "statut": "contredite"}]}]}
    r, _ = ia(TEXTE_C, extraction, jugements)
    montre("Résultat principal contredit", r)
    assert r.fiabilite.score <= 0.4 and r.fiabilite.categorie == "peu_documente"
    assert r.sources[0].pertinente and r.sources[0].contredites == 1


def test_affirmation_centrale_contredite_malgre_des_confirmations():
    extraction = {"resume": "Essai de 2020.", "affirmations": [
        aff("Un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("a comparé 21 720 participants vaccinés à 21 728 participants sous placebo", "nombre"),
        aff("Le vaccin BNT162b2 était efficace à 95 % pour prévenir la Covid-19", "resultat"),
        aff("Il protège 100 % des personnes vaccinées", "resultat"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": EFFECTIFS,
         "valeurs": [{"valeur_texte": "21 720", "valeur_source": "21,720", "statut": "confirmee"},
                     {"valeur_texte": "21 728", "valeur_source": "21,728", "statut": "confirmee"}]},
        {"affirmation_id": 3, "statut": "confirmee", "document_id": "D1", "citation": EFFICACITE,
         "valeurs": [{"valeur_texte": "95 %", "valeur_source": "95%", "statut": "confirmee"}]},
        {"affirmation_id": 4, "statut": "contredite", "document_id": "D1", "citation": EFFICACITE,
         "valeurs": [{"valeur_texte": "100 %", "valeur_source": "95%", "statut": "contredite"}]},
    ]}
    r, _ = ia(TEXTE_F, extraction, jugements)
    montre("Affirmation centrale contredite (deux autres confirmées)", r)
    assert r.affirmations[3].verification.statut == "contredite"
    # Une affirmation centrale contredite pèse plus qu'une contradiction secondaire : plafond 40 %.
    assert any(p.valeur == 0.4 and "centrale" in p.motif for p in r.fiabilite.decomposition.plafonds)
    assert sans_minimum(r) and r.fiabilite.score <= 0.4 and r.fiabilite.categorie == "peu_documente"


TEXTE_DEUX = ("Dans une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068), les chercheurs décrivent "
              "un bâtiment scolaire refroidi par ventilation naturelle nocturne et refroidissement évaporatif indirect. "
              "Ils y ont observé un bon confort thermique en été, sauf pendant les vagues de chaleur. "
              "Par ailleurs, selon l’essai décrit sur https://pubmed.ncbi.nlm.nih.gov/33301246/, le vaccin BNT162b2 était "
              "efficace à 95 % pour prévenir la Covid-19. "
              "Hilde Breesch, Bart Merema et Alexis Versele ont publié ces mesures en 2018 dans la revue Fluids.")


def test_plusieurs_sources_chacune_verifiee_aucune_preuve_comptee_deux_fois():
    extraction = {"resume": "Deux études.", "affirmations": [
        aff("Dans une étude publiée en 2018 dans la revue Fluids (DOI : 10.3390/fluids3040068)", "reference", source=True),
        aff("un bâtiment scolaire refroidi par ventilation naturelle nocturne et refroidissement évaporatif indirect", "fait"),
        aff("Ils y ont observé un bon confort thermique en été, sauf pendant les vagues de chaleur", "resultat"),
        aff("le vaccin BNT162b2 était efficace à 95 % pour prévenir la Covid-19", "resultat"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": SYSTEME},
        {"affirmation_id": 3, "statut": "confirmee", "document_id": "D1", "citation": RESULTAT},
        {"affirmation_id": 4, "statut": "confirmee", "document_id": "D2", "citation": EFFICACITE,
         "valeurs": [{"valeur_texte": "95 %", "valeur_source": "95%", "statut": "confirmee"}]},
    ]}
    r, demandes = ia(TEXTE_DEUX, extraction, jugements)
    montre("Plusieurs sources", r)
    # Deux publications : Fluids (DOI, puis citée une 2ᵉ fois sans DOI → non dédoublée) et NEJM (adresse PubMed).
    assert [(x.doi, x.detection) for x in r.references] == [(FLUIDS, "doi"), (NEJM, "adresse")]
    nejm = r.references[1]
    assert nejm.statut == "resolue" and "33301246" in nejm.identification and nejm.cite_comme.endswith("33301246/")
    assert [s.identifiant for s in r.sources] == [FLUIDS, NEJM]
    assert [s.confirmees for s in r.sources] == [2, 1] and all(s.pertinente for s in r.sources)
    preuves = axe(r, "preuves")
    assert (preuves.alpha, preuves.beta) == (1 + 3, 1)  # trois affirmations, chacune une fois
    refs = axe(r, "references")
    assert len({(o.explication) for o in refs.observations}) == len(refs.observations)  # aucun élément compté deux fois
    assert sans_minimum(r)


# --------------------------------------------------------------------------- détection des sources


def test_selon_une_etude_ou_le_seul_nom_d_une_revue_ne_sont_pas_des_sources():
    texte = "Selon une étude, la ventilation nocturne réduit la température. Des chercheurs de la revue Nature l’ont montré en 2019."
    assert sources.citations(texte, []) == [] and sources.adresses(texte) == []
    r = sans_ia(texte)
    assert r.references == [] and sans_minimum(r)


def test_reference_sans_doi_identifiee_chez_crossref():
    texte = ("Dans une étude publiée en 2018 dans la revue Fluids, Hilde Breesch, Bart Merema et Alexis Versele ont évalué "
             "le confort d’été dans des salles de cours.")
    r = sans_ia(texte)
    ref = r.references[0]
    assert (ref.doi, ref.detection, ref.statut, ref.passage.texte) == (FLUIDS, "reference", "resolue", "Fluids")
    assert "revue (Fluids), auteurs (Breesch, Merema, Versele) et année (2018)" in ref.identification
    assert r.sources[0].type_libelle == "Référence bibliographique (sans DOI)"


def test_titre_cite_entre_guillemets_identifie():
    texte = ("D’après l’article « Ventilative Cooling in a School Building: Evaluation of the Measured Performances », "
             "le bâtiment est rafraîchi la nuit.")
    ref = sans_ia(texte).references[0]
    assert (ref.doi, ref.detection) == (FLUIDS, "reference") and "titre cité correspond" in ref.identification


def test_reference_incomplete_jamais_attribuee_a_une_publication_voisine():
    # Réponse réelle de Crossref : aucune notice ne porte à la fois l'auteur Polack, la revue et l'année.
    texte = "Polack et al. (2020) ont publié dans The New England Journal of Medicine un essai sur 43 548 participants."
    r = sans_ia(texte)
    ref = r.references[0]
    assert (ref.statut, ref.detection) == ("non_identifiee", "reference") and "n’est pas identifiée" in ref.message
    assert not r.sources[0].pertinente and sans_minimum(r)


def test_adresse_pubmed_convertie_en_doi_par_europe_pmc():
    ident = sources.identifier_adresse("https://pubmed.ncbi.nlm.nih.gov/33301246/")
    assert ident.doi == NEJM
    assert sources.identifier_adresse("https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7745181/").doi == NEJM


def test_doi_lu_dans_les_metadonnees_d_une_vraie_page_d_article():
    import json
    pages = json.loads((Path(__file__).parent / "data" / "contenus" / "pages_editeurs.json").read_text(encoding="utf-8"))
    assert sources.doi_de_page(pages["https://dx.plos.org/10.1371/journal.pmed.0020124"]["corps"]) == "10.1371/journal.pmed.0020124"


def test_page_refusee_rapportee_jamais_contournee():
    ident = sources.identifier_adresse("https://www.mdpi.com/2311-5521/3/4/68")  # réponse réelle : 403
    assert ident.doi is None and "HTTP 403" in ident.explication and "aucun contournement" in ident.explication


def test_meme_publication_citee_par_doi_et_par_adresse_comptee_une_fois():
    texte = ("L’essai (DOI : 10.1056/NEJMoa2034577) est aussi sur https://pubmed.ncbi.nlm.nih.gov/33301246/ : "
             "le vaccin était efficace à 95 %.")
    r = sans_ia(texte)
    assert [x.doi for x in r.references] == [NEJM] and len(r.sources) == 1


def test_aucun_minimum_et_plafond_applique():
    from app.schemas.analysis import Axe
    from app.services import fiabilite

    axes = [Axe(cle="source", libelle="s", question="q", poids=1, alpha=1, beta=9, moyenne=0.1, observations=[])]
    f = fiabilite.combiner(axes, "ia", plafond=0.6)
    assert (f.score, f.plancher, f.plafond) == (0.1, None, None)  # sous le plafond : rien n'est coupé, rien n'est relevé
    axes[0] = axes[0].model_copy(update={"moyenne": 0.9})
    f = fiabilite.combiner(axes, "ia", plafond=0.6)
    assert (f.score, f.plafond, f.pourcentage) == (0.6, 0.6, 60)
    assert f.incertitude.haut_pourcentage <= 60  # la fourchette affichée ne dépasse jamais le plafond
