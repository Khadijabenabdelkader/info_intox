"""Confrontation des affirmations aux sources : dates, nombres, références, score.

Reproductible et hors ligne : les DOI sont résolus par les notices Crossref réelles
enregistrées dans tests/data/crossref (voir conftest.py). Le modèle d'IA est remplacé par
des réponses fixes : on teste ici ce que le SERVEUR fait de ces réponses (contrôle des
citations, des chiffres, du score), y compris quand le modèle se trompe ou invente.
"""

import pytest

from app.schemas.analysis import AnalyseLlm, AnalyzeRequest
from app.services import quantites, references, regles
from app.services.analysis_service import construire_rapport
from app.services.verification import VerificationLlm

FLUIDS = "10.3390/fluids3040068"
NEJM = "10.1056/NEJMoa2034577"

TEXTE_A = (
    "Dans une étude publiée en 300 dans la revue Fluids (DOI : 10.3390/fluids3040068), Hilde Breesch, Bart Merema "
    "et Alexis Versele ont évalué le confort d’été dans deux salles de cours de la KU Leuven à Gand. Durant la saison "
    "de rafraîchissement de 2017, ils ont suivi les températures intérieures, l’occupation et l’ouverture des fenêtres. "
    "Le bâtiment combinait ventilation naturelle nocturne et refroidissement évaporatif indirect. Les chercheurs ont "
    "observé un bon confort thermique en été, sauf pendant les vagues de chaleur ou les périodes de forte occupation."
)
TEXTE_B = TEXTE_A.replace("publiée en 300", "publiée en 2018")

# Phrases exactes du résumé Crossref de l'article (tests/data/crossref/10.3390_fluids3040068.json).
SALLES = "The test lecture rooms on Katholieke Universiteit Leuven (KU Leuven) Ghent Technology Campus (Belgium)"
MESURES = ("Long-term measurements of internal temperatures, occupancy, opening of windows and IEC were carried out "
           "in the cooling season of 2017.")
SYSTEME = "The building is cooled by natural night ventilation and indirect evaporative cooling (IEC)."
RESULTAT = "The results show that good thermal summer comfort was measured except during heat waves and/or periods with high occupancy."


def aff(extrait, type_="fait", enonce=None, source=False):
    return {"enonce": enonce or extrait, "extrait": extrait, "type": type_,
            "source": {"present": source, "extrait": extrait if source else None, "explication": "Référence citée." if source else ""}}


def extraction_fluids(annee: str) -> dict:
    """Ce qu'un modèle bien réglé renvoie : des affirmations atomiques, valeurs recopiées telles quelles."""
    return {
        "resume": f"Le texte présente une étude publiée en {annee} sur le confort d’été dans des salles de cours.",
        "affirmations": [
            aff(f"Dans une étude publiée en {annee} dans la revue Fluids (DOI : 10.3390/fluids3040068)", "reference", source=True),
            aff("Hilde Breesch, Bart Merema et Alexis Versele", "identite"),
            aff("ont évalué le confort d’été dans deux salles de cours de la KU Leuven à Gand", "lieu"),
            aff("Durant la saison de rafraîchissement de 2017", "date"),
            aff("ils ont suivi les températures intérieures, l’occupation et l’ouverture des fenêtres", "methode"),
            aff("Le bâtiment combinait ventilation naturelle nocturne et refroidissement évaporatif indirect", "fait"),
            aff("Les chercheurs ont observé un bon confort thermique en été, sauf pendant les vagues de chaleur ou les périodes de forte occupation", "resultat"),
        ],
    }


def jugements_fluids() -> dict:
    return {"verifications": [
        {"affirmation_id": 1, "statut": "sans_objet"},
        {"affirmation_id": 2, "statut": "sans_objet"},
        {"affirmation_id": 3, "statut": "partiellement_confirmee", "document_id": "D1", "citation": SALLES,
         "explication": "La source confirme des salles de cours de la KU Leuven, campus de Gand, sans en donner le nombre.",
         # Le modèle « invente » une valeur source : elle n'est pas dans la citation, le serveur doit la refuser.
         "valeurs": [{"valeur_texte": "deux", "valeur_source": "2", "statut": "confirmee", "explication": "Deux salles."}]},
        {"affirmation_id": 4, "statut": "confirmee", "document_id": "D1", "citation": MESURES,
         "explication": "Les mesures ont été faites pendant la saison de rafraîchissement 2017."},
        {"affirmation_id": 5, "statut": "confirmee", "document_id": "D1", "citation": MESURES,
         "explication": "Températures intérieures, occupation et ouverture des fenêtres ont été mesurées."},
        {"affirmation_id": 6, "statut": "confirmee", "document_id": "D1", "citation": SYSTEME,
         "explication": "Ventilation nocturne naturelle et refroidissement évaporatif indirect."},
        {"affirmation_id": 7, "statut": "confirmee", "document_id": "D1", "citation": RESULTAT,
         "explication": "Bon confort d’été, sauf canicules et forte occupation."},
    ]}


def ia(texte, extraction, jugements=None, titre=None):
    demandes_recues = []

    def verificateur(demandes, documents):
        demandes_recues.append((demandes, documents))
        return VerificationLlm.model_validate(jugements or {"verifications": []})

    r = construire_rapport(AnalyzeRequest(texte=texte, titre=titre), AnalyseLlm.model_validate(extraction), "faux", 0,
                           verificateur=verificateur)
    return r, demandes_recues


def sans_ia(texte):
    return construire_rapport(AnalyzeRequest(texte=texte), regles.analyser(texte), "règles locales", 0, mode="regles")


def point(a, aspect):
    return next(p for p in a.verification.points if p.aspect == aspect)


# --------------------------------------------------------------------------- dates et nombres : rôle par le contexte


def test_un_nombre_n_est_une_annee_que_par_son_contexte():
    roles = {v.brut: v.role for v in quantites.valeurs(TEXTE_A)}
    assert roles["300"] == "annee_publication"  # « publiée en 300 » : année de publication, même improbable
    assert roles["2017"] == "periode"  # « durant la saison … de 2017 » : période d'observation
    assert roles["deux"] == "quantite"
    assert "10.3390" not in roles and "3040068" not in roles  # le DOI ne produit aucun nombre
    autres = {v.brut: v.role for v in quantites.valeurs("Vol. 3, n° 4, article 68. Il y avait 2017 élèves et 25 % d’absents.")}
    assert autres == {"3": "volume", "4": "numero", "68": "article", "2017": "quantite", "25 %": "pourcentage"}


# --------------------------------------------------------------------------- Test A : référence fournie, année fausse


def test_A_annee_de_publication_fausse_detectee_et_expliquee():
    r, demandes = ia(TEXTE_A, extraction_fluids("300"), jugements_fluids())
    ref = r.references[0]
    assert (ref.doi, ref.statut, ref.origine) == (FLUIDS, "resolue", "crossref")
    assert ref.titre == "Ventilative Cooling in a School Building: Evaluation of the Measured Performances"
    assert ref.auteurs == ["Hilde Breesch", "Bart Merema", "Alexis Versele"]
    assert (ref.revue, ref.volume, ref.numero, ref.article, ref.date_publication) == ("Fluids", "3", "4", "68", "2018-09-23")

    a1, a2, a3, a4, a5, a6, a7 = r.affirmations
    assert a1.verification.statut == "contredite"
    pub = point(a1, "annee_publication")
    assert (pub.statut, pub.valeur_texte, pub.valeur_source) == ("contredite", "300", "2018")
    assert "23 septembre 2018" in pub.explication and "pas une année de publication possible" in pub.explication
    assert pub.preuve and pub.preuve.extrait == "2018-09-23"
    assert point(a1, "doi").statut == "confirmee" and point(a1, "revue").statut == "confirmee"
    # Les autres éléments sont vérifiés séparément : le DOI juste ne valide pas tout le texte.
    assert point(a2, "auteurs").statut == "confirmee" and a2.verification.statut == "confirmee"
    # 2017 = collecte des données, 2018 = publication : deux faits distincts, pas une contradiction.
    periode = point(a4, "periode")
    assert periode.statut == "confirmee" and periode.valeur_source == "2017"
    assert "collecte des données" in periode.explication and "2018" in periode.explication
    assert "cooling season of 2017" in periode.preuve.extrait
    # « deux salles » : le résumé ne donne aucun nombre → non vérifié, et la valeur « 2 » inventée est refusée.
    deux = point(a3, "quantite")
    assert deux.statut == "non_verifiable" and deux.valeur_source is None
    assert a3.verification.statut == "partiellement_confirmee"
    for a, extrait in ((a5, MESURES), (a6, SYSTEME), (a7, RESULTAT)):
        assert a.verification.statut == "confirmee" and point(a, "contenu").preuve.extrait == extrait
    # Le modèle n'a pas eu à juger ce que le serveur avait déjà contrôlé.
    assert "Année de publication" in demandes[0][0][0]["deja_controle"]

    f = r.fiabilite
    assert f.score <= 0.6 and f.categorie != "bien_documente"
    # Le fragment « Hilde Breesch, … » ne nomme pas la source, mais la phrase cite un DOI vérifié.
    assert next(c for c in a2.evaluation.criteres if c.cle == "source").documente
    assert any("300 dans le texte, 2018 dans la source" in x for x in f.raisons)
    assert r.verification.contredites == 1 and r.verification.valeurs_contredites == 1


def test_A_sans_ia_les_controles_du_serveur_restent():
    r = sans_ia(TEXTE_A)
    a1 = r.affirmations[0]
    assert point(a1, "annee_publication").statut == "contredite"
    assert point(a1, "auteurs").statut == "confirmee"
    a2 = next(a for a in r.affirmations if "2017" in a.passage.texte)
    assert point(a2, "periode").statut == "confirmee"
    # Sans IA, le sens des phrases n'est pas jugé : non vérifié, jamais « contredit ».
    a3 = next(a for a in r.affirmations if "Le bâtiment" in a.passage.texte)
    assert a3.verification.statut == "non_verifiable"


# --------------------------------------------------------------------------- Test B : texte cohérent


def test_B_texte_coherent_aucune_contradiction_inventee():
    rb, _ = ia(TEXTE_B, extraction_fluids("2018"), jugements_fluids())
    ra, _ = ia(TEXTE_A, extraction_fluids("300"), jugements_fluids())
    assert all(a.verification.statut != "contredite" for a in rb.affirmations)
    assert point(rb.affirmations[0], "annee_publication").statut == "confirmee"
    assert rb.affirmations[0].verification.statut == "confirmee"
    assert rb.fiabilite.plafond is None and rb.verification.contredites == 0
    assert rb.fiabilite.score > ra.fiabilite.score
    assert sans_ia(TEXTE_B).verification.contredites == 0


# --------------------------------------------------------------------------- Test C : pourcentage faux

TEXTE_C = ("Selon un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577), "
           "le vaccin BNT162b2 a été efficace à 75 % pour prévenir la Covid-19.")
EFFICACITE = "BNT162b2 was 95% effective in preventing Covid-19"


def test_C_pourcentage_different_de_la_source_contredit():
    extraction = {"resume": "Un essai publié en 2020.", "affirmations": [
        aff("Selon un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("le vaccin BNT162b2 a été efficace à 75 % pour prévenir la Covid-19", "resultat"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 1, "statut": "sans_objet"},
        {"affirmation_id": 2, "statut": "contredite", "document_id": "D1", "citation": EFFICACITE,
         "explication": "L’essai mesure une efficacité de 95 %, pas de 75 %.",
         "valeurs": [{"valeur_texte": "75 %", "valeur_source": "95%", "statut": "contredite", "explication": "La source donne 95 %."}]},
    ]}
    r, _ = ia(TEXTE_C, extraction, jugements)
    assert r.affirmations[0].verification.statut == "confirmee"  # 2020, NEJM, DOI : exacts
    a2 = r.affirmations[1]
    p = point(a2, "pourcentage")
    assert (p.statut, p.valeur_texte, p.valeur_source) == ("contredite", "75 %", "95%")
    assert p.preuve.extrait == EFFICACITE and a2.verification.statut == "contredite"
    assert r.fiabilite.score <= 0.6 and r.fiabilite.categorie != "bien_documente"
    # Sans IA : la différence est montrée avec le passage de la source, sans conclure seule à une contradiction.
    q = point(sans_ia(TEXTE_C).affirmations[0], "pourcentage")
    # La preuve est la phrase même de l'article (résumé indexé par Europe PMC : Crossref n'en a pas).
    assert q.statut == "non_verifiable" and "95%" in q.explication and EFFICACITE in q.preuve.extrait
    assert q.preuve.origine == "europepmc" and q.preuve.url == "https://europepmc.org/article/PMC/PMC7745181"


# --------------------------------------------------------------------------- Test D : valeur absente des sources

TEXTE_D = ("D’après l’article publié en 2018 dans Fluids (DOI : 10.3390/fluids3040068), la température intérieure "
           "n’a jamais dépassé 26 °C dans les salles de cours.")


def test_D_valeur_absente_non_verifiable_sans_valeur_de_remplacement():
    extraction = {"resume": "Article de 2018.", "affirmations": [
        aff("D’après l’article publié en 2018 dans Fluids (DOI : 10.3390/fluids3040068)", "reference", source=True),
        aff("la température intérieure n’a jamais dépassé 26 °C dans les salles de cours", "nombre"),
    ]}
    # Le modèle prétend confirmer 26 °C avec une phrase qui ne contient pas ce chiffre.
    jugements = {"verifications": [{"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": RESULTAT,
                                    "valeurs": [{"valeur_texte": "26 °C", "valeur_source": "26 °C", "statut": "confirmee"}]}]}
    for r in (ia(TEXTE_D, extraction, jugements)[0], sans_ia(TEXTE_D)):
        a = next(x for x in r.affirmations if "26" in x.passage.texte)
        p = point(a, "temperature")
        assert p.statut == "non_verifiable" and p.valeur_source is None
        assert a.verification.statut != "confirmee" and a.verification.statut != "contredite"


# --------------------------------------------------------------------------- Test E : affirmations qualitatives

TEXTE_E = ("Une étude parue dans la revue Fluids (DOI : 10.3390/fluids3040068) décrit un bâtiment scolaire refroidi "
           "par ventilation naturelle nocturne et refroidissement évaporatif indirect. Selon les auteurs, la ventilation "
           "nocturne et le refroidissement évaporatif fonctionnent très bien.")


def test_E_texte_scientifique_sans_chiffre():
    extraction = {"resume": "Étude sur un bâtiment scolaire.", "affirmations": [
        aff("Une étude parue dans la revue Fluids (DOI : 10.3390/fluids3040068)", "reference", source=True),
        aff("décrit un bâtiment scolaire refroidi par ventilation naturelle nocturne et refroidissement évaporatif indirect", "fait"),
        aff("la ventilation nocturne et le refroidissement évaporatif fonctionnent très bien", "resultat"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": SYSTEME, "explication": "Même système."},
        {"affirmation_id": 3, "statut": "confirmee", "document_id": "D1", "citation": "Both nighttime ventilation and IEC operate very well.",
         "explication": "La source le dit explicitement."},
    ]}
    r, _ = ia(TEXTE_E, extraction, jugements)
    assert [a.verification.statut for a in r.affirmations] == ["confirmee", "confirmee", "confirmee"]
    assert not any(p.aspect in quantites.ROLES_ANNEE for a in r.affirmations for p in a.verification.points)
    assert r.fiabilite.plafond is None and any(a.cle == "preuves" for a in r.fiabilite.axes)


# --------------------------------------------------------------------------- Test F : partiellement correct

TEXTE_F = ("Un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577) a comparé "
           "21 720 participants vaccinés à 21 728 participants sous placebo. Le vaccin BNT162b2 était efficace à 95 % "
           "pour prévenir la Covid-19. Il protège 100 % des personnes vaccinées.")
EFFECTIFS = "21,720 with BNT162b2 and 21,728 with placebo"


def test_F_statuts_distincts_et_score_qui_reflete_les_preuves():
    extraction = {"resume": "Essai de 2020.", "affirmations": [
        aff("Un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("a comparé 21 720 participants vaccinés à 21 728 participants sous placebo", "nombre"),
        aff("Le vaccin BNT162b2 était efficace à 95 % pour prévenir la Covid-19", "resultat"),
        aff("Il protège 100 % des personnes vaccinées", "resultat"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": EFFECTIFS, "explication": "Mêmes effectifs.",
         "valeurs": [{"valeur_texte": "21 720", "valeur_source": "21,720", "statut": "confirmee"},
                     {"valeur_texte": "21 728", "valeur_source": "21,728", "statut": "confirmee"}]},
        {"affirmation_id": 3, "statut": "confirmee", "document_id": "D1", "citation": EFFICACITE, "explication": "95 %.",
         "valeurs": [{"valeur_texte": "95 %", "valeur_source": "95%", "statut": "confirmee"}]},
        {"affirmation_id": 4, "statut": "contredite", "document_id": "D1", "citation": EFFICACITE,
         "explication": "L’efficacité mesurée est de 95 %, pas de 100 %.",
         "valeurs": [{"valeur_texte": "100 %", "valeur_source": "95%", "statut": "contredite"}]},
    ]}
    r, _ = ia(TEXTE_F, extraction, jugements)
    statuts = [a.verification.statut for a in r.affirmations]
    assert statuts == ["confirmee", "confirmee", "confirmee", "contredite"]
    assert point(r.affirmations[0], "annee_publication").valeur_source == "2020"
    assert point(r.affirmations[0], "revue").statut == "confirmee"
    assert {p.valeur_source for p in r.affirmations[1].verification.points if p.aspect == "quantite"} == {"21,720", "21,728"}
    # Trois affirmations exactes ne masquent pas la contradiction : score plafonné.
    assert r.fiabilite.score <= 0.6 and r.fiabilite.categorie != "bien_documente"
    preuves = next(a for a in r.fiabilite.axes if a.cle == "preuves")
    # Axe scientifique : 2 affirmations confirmées ; 1 contredite sur une valeur (poids 2). La référence
    # (affirmation 1) compte à part, dans l'axe bibliographique.
    assert (preuves.alpha, preuves.beta) == (1 + 2, 1 + 2)
    refs = next(a for a in r.fiabilite.axes if a.cle == "references")
    assert refs.beta == 1 and refs.alpha >= 3  # DOI, année, revue : conformes, chacun compté une fois


def test_plafond_une_contradiction_empeche_bien_documente():
    from app.services import fiabilite
    from app.schemas.analysis import Axe

    axes = [Axe(cle="source", libelle="s", question="q", poids=1, alpha=9, beta=1, moyenne=0.9, observations=[])]
    assert fiabilite.combiner(axes, "ia").categorie == "bien_documente"
    coupe = fiabilite.combiner(axes, "ia", plafond=0.6)
    assert (coupe.score, coupe.plafond, coupe.categorie) == (0.6, 0.6, "a_verifier")
    assert fiabilite.combiner(axes[:0] + [axes[0].model_copy(update={"moyenne": 0.3})], "ia", plafond=0.6).plafond is None


def test_doi_inexistant_n_est_pas_une_source():
    extraction = {"resume": "", "affirmations": [aff("Une étude publiée en 2021 (DOI : 10.9999/n-existe-pas.2046)", "reference", source=True)]}
    import app.services.references as module

    texte = "Une étude publiée en 2021 (DOI : 10.9999/n-existe-pas.2046) montre que la façade refroidit les classes."
    ancien = (module.doi_existe, module.telecharger_crossref)
    try:
        module.doi_existe = lambda doi, config=None: False
        module.telecharger_crossref = lambda doi, config=None: None
        references.vider_cache()
        r, _ = ia(texte, extraction)
    finally:
        module.doi_existe, module.telecharger_crossref = ancien
    assert not next(c for c in r.affirmations[0].evaluation.criteres if c.cle == "source").documente


# --------------------------------------------------------------------------- garde-fous du serveur


def test_citation_inventee_par_le_modele_ecartee():
    extraction = {"resume": "", "affirmations": [aff("Le bâtiment combinait ventilation naturelle nocturne et refroidissement évaporatif indirect")]}
    jugement = {"verifications": [{"affirmation_id": 1, "statut": "confirmee", "document_id": "D1",
                                   "citation": "The school reached record cooling performance in all classrooms."}]}
    texte = TEXTE_B
    r, _ = ia(texte, extraction, jugement)
    a = r.affirmations[0]
    assert a.verification.statut == "non_verifiable"
    assert any("est introuvable dans la source" in d and "record cooling" in d for d in r.controle.details)


def test_absence_de_preuve_jamais_tenue_pour_contradiction():
    extraction = {"resume": "", "affirmations": [aff("Les chercheurs ont observé un bon confort thermique en été, sauf pendant les vagues de chaleur ou les périodes de forte occupation")]}
    jugement = {"verifications": [{"affirmation_id": 1, "statut": "contredite", "document_id": "D1", "citation": None}]}
    r, _ = ia(TEXTE_B, extraction, jugement)
    assert r.affirmations[0].verification.statut == "non_verifiable"
    assert r.fiabilite.plafond is None


def test_source_du_musee_qui_ne_mesure_pas_ne_confirme_rien():
    # « elle ne mesure aucune baisse de 8 °C » (commentaire du musée) ne confirme pas 8 °C.
    r = sans_ia("La façade réduit la température de 8 °C dans toutes les classes.")
    a = r.affirmations[0]
    assert a.verification.statut == "source_insuffisante"
    assert point(a, "temperature").statut == "source_insuffisante"
    assert not any(x.cle == "preuves" for x in r.fiabilite.axes)


def test_reformulations_et_resume_ne_gardent_aucune_valeur_inventee():
    extraction = extraction_fluids("300")
    extraction["affirmations"][0]["enonce"] = "Une étude a été publiée en 2018 dans la revue Fluids."  # « corrige » 300
    extraction["resume"] = "Le texte décrit une étude de 2019. Elle porte sur le confort d’été."
    extraction["a_verifier"] = [{"element": "Date réelle : 2019", "raison": "à confirmer"}, {"element": "L’année 300", "raison": "improbable"}]
    r, _ = ia(TEXTE_A, extraction, jugements_fluids())
    assert r.affirmations[0].enonce == r.affirmations[0].passage.texte  # la valeur du texte (300) est montrée telle quelle
    assert r.resume == "Elle porte sur le confort d’été."
    assert [v.element for v in r.a_verifier] == ["L’année 300"]


def test_registre_injoignable_rien_n_est_declare_faux(monkeypatch):
    def hors_ligne(doi, config=None):
        raise references.Inaccessible("réseau")

    monkeypatch.setattr(references, "telecharger_crossref", hors_ligne)
    monkeypatch.setattr(references, "depuis_catalogue", lambda doi: None)
    references.vider_cache()
    r = sans_ia(TEXTE_A)
    assert r.references[0].statut == "inaccessible"
    assert r.verification.contredites == 0
    assert point(r.affirmations[0], "annee_publication").statut == "non_verifiable"


def test_doi_inexistant_signale():
    references.vider_cache()
    import app.services.references as module

    texte = "Une étude publiée en 2021 (DOI : 10.9999/n-existe-pas.2046) montre que la façade refroidit les classes."
    module_doi_existe = module.doi_existe
    try:
        module.doi_existe = lambda doi, config=None: False
        module.telecharger_crossref = lambda doi, config=None: None
        r = sans_ia(texte)
    finally:
        module.doi_existe = module_doi_existe
    assert r.references[0].statut == "introuvable"
    assert point(r.affirmations[0], "doi").statut == "contredite"


@pytest.mark.parametrize("texte", [TEXTE_A, TEXTE_C, TEXTE_F])
def test_toute_valeur_source_vient_d_un_passage_cite(texte):
    r = sans_ia(texte)
    for a in r.affirmations:
        for p in a.verification.points:
            if p.valeur_source and p.aspect not in ("doi", "auteurs", "revue"):
                assert p.preuve and p.preuve.extrait
                assert any(str(int(x)) in p.preuve.extrait.replace(",", "") for x in quantites.nombres_de(p.valeur_source))
            if p.passage:
                assert r.texte[p.passage.debut:p.passage.fin] == p.passage.texte


# --------------------------------------------------------------------------- corrections issues des essais réels


def test_C_contradiction_constatee_pour_l_affirmation_s_applique_a_la_valeur():
    # Essai réel : le modèle conclut « contredite » pour l'affirmation mais laisse la valeur « non_verifiable ».
    extraction = {"resume": "Un essai publié en 2020.", "affirmations": [
        aff("Selon un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("le vaccin BNT162b2 a été efficace à 75 % pour prévenir la Covid-19", "resultat"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 1, "statut": "sans_objet"},
        {"affirmation_id": 2, "statut": "contredite", "document_id": "D1", "citation": EFFICACITE,
         "explication": "L’essai mesure 95 %.",
         "valeurs": [{"valeur_texte": "75 %", "valeur_source": "95%", "statut": "non_verifiable", "explication": "?"}]},
    ]}
    r, _ = ia(TEXTE_C, extraction, jugements)
    assert point(r.affirmations[1], "pourcentage").statut == "contredite"


def test_tirets_typographiques_et_nombres_negatifs():
    assert quantites.valeurs("contre la Covid‑19 (tiret insécable) et la Covid–19") == []
    lus = [(v.nombre, v.role) for v in quantites.valeurs("conservé à −70 °C, puis une baisse de -3 %")]
    assert lus == [(-70.0, "temperature"), (-3.0, "pourcentage")]
    assert [v.nombre for v in quantites.valeurs("entre 2017-2018")] == [2017.0, 2018.0]  # un intervalle, pas -2018


def test_raisons_du_score_sans_double_point():
    r, _ = ia(TEXTE_A, extraction_fluids("300"), jugements_fluids())
    assert r.fiabilite.raisons and not any(".." in x for x in r.fiabilite.raisons)


def test_verificateur_attend_une_fois_le_quota_par_minute(monkeypatch):
    from app.config import Settings
    from app.services import groq_service
    from app.services.groq_service import ErreurAnalyse, ServiceGroq

    service = ServiceGroq(Settings(groq_api_key="cle-de-test", ia_desactivee=False))
    reponses = [ErreurAnalyse(429, "trop_de_demandes", "quota", attente=6.6), '{"verifications": []}']
    attentes = []

    def appeler(*_a, **_k):
        r = reponses.pop(0)
        if isinstance(r, Exception):
            raise r
        return r

    monkeypatch.setattr(service, "_appeler", appeler)
    # Seul le « time » du module est remplacé : remplacer time.sleep pour tout le processus ferait
    # tourner à vide les fils d'arrière-plan (ex. surveillance d'un client MongoDB), qui
    # rempliraient « attentes » et ralentiraient la suite de plusieurs minutes.
    from types import SimpleNamespace
    monkeypatch.setattr(groq_service, "time", SimpleNamespace(sleep=attentes.append))
    assert service.verifier([], []).verifications == [] and attentes == [7.1]
    # Délai trop long ou second refus : l'erreur remonte (la vérification par l'IA est alors signalée indisponible).
    reponses[:] = [ErreurAnalyse(429, "trop_de_demandes", "quota", attente=45.0)]
    with pytest.raises(ErreurAnalyse):
        service.verifier([], [])


def test_citation_prefixee_du_nom_du_champ_acceptee_si_exacte():
    extraction = {"resume": "Un essai publié en 2020.", "affirmations": [
        aff("Selon un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("le vaccin BNT162b2 a été efficace à 75 % pour prévenir la Covid-19", "resultat"),
    ]}
    def jugements(citation):
        return {"verifications": [{"affirmation_id": 2, "statut": "contredite", "document_id": "D1", "citation": citation,
                                   "explication": "95 %.", "valeurs": [{"valeur_texte": "75 %", "valeur_source": "95%", "statut": "contredite"}]}]}
    r, _ = ia(TEXTE_C, extraction, jugements(f"Extrait de l’article (cité par le musée) texte: {EFFICACITE}"))
    assert point(r.affirmations[1], "pourcentage").statut == "contredite"
    # Préfixe retiré, mais une citation altérée reste refusée.
    r, _ = ia(TEXTE_C, extraction, jugements(f"Extrait de l’article (cité par le musée) texte: {EFFICACITE.replace('95%', '97%')}"))
    assert point(r.affirmations[1], "pourcentage").statut != "contredite"


def test_F_valeur_confirmee_par_l_ia_sans_liste_de_valeurs():
    # Essai réel : le modèle confirme l'affirmation (citation exacte) sans détailler les valeurs.
    extraction = {"resume": "Essai de 2020.", "affirmations": [
        aff("Un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("21 720 participants vaccinés", "nombre"),
        aff("Il protège 100 % des personnes vaccinées", "resultat"),
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": EFFECTIFS, "explication": "Mêmes effectifs."},
        {"affirmation_id": 3, "statut": "confirmee", "document_id": "D1", "citation": EFFICACITE, "explication": "?"},
    ]}
    r, _ = ia(TEXTE_F, extraction, jugements)
    p = point(r.affirmations[1], "quantite")
    assert (p.statut, p.valeur_source, p.origine) == ("confirmee", "21,720", "ia") and r.affirmations[1].verification.statut == "confirmee"
    # Une « confirmation » dont la citation ne contient pas la valeur ne promeut rien.
    assert point(r.affirmations[2], "pourcentage").statut == "non_verifiable"
    assert r.affirmations[2].verification.statut != "confirmee"


def test_justifications_sans_double_point():
    r, _ = ia(TEXTE_A, extraction_fluids("300"), jugements_fluids())
    assert all(".." not in a.verification.justification for a in r.affirmations)
