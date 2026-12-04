"""Crossref pour la référence, l'article lui-même pour les résultats — tests HORS LIGNE.

Toutes les réponses utilisées sont réelles et enregistrées (tests/data/crossref : notices
api.crossref.org ; tests/data/contenus : Europe PMC et pages des éditeurs, voir LISEZMOI.txt).
Le modèle d'IA est remplacé par des jugements fixes : on teste ce que le SERVEUR en fait.
Les tests d'accès réel au réseau sont dans test_reseau.py (lancés séparément).
"""

from pathlib import Path

import httpx
import pytest

from app.config import settings
from app.services import contenus, references, verification
from test_verification import EFFICACITE, TEXTE_A, TEXTE_C, aff, extraction_fluids, ia, jugements_fluids, point, sans_ia

# Fonctions réseau d'origine (les fixtures hors ligne les remplacent ensuite).
TELECHARGER_CROSSREF = references.telecharger_crossref

FLUIDS = "10.3390/fluids3040068"
NEJM = "10.1056/nejmoa2034577"
PLOS = "10.1371/journal.pmed.0020124"
LANCET_RETRACTE = "10.1016/s0140-6736(20)31180-6"
AGE_MEDIAN = "The median age was 52 years"  # phrase du texte intégral (Results › Participants), absente du résumé
XML_NEJM = Path(__file__).parent / "data" / "contenus" / "europepmc_PMC7745181.xml"


def ref_de(r, doi):
    return next(x for x in r.references if x.doi == doi)


def lus(x):
    return {(c.origine, c.nature): c for c in x.contenus}


# --------------------------------------------------------------------------- métadonnées Crossref


def test_doi_valide_metadonnees_completes():
    x = ref_de(sans_ia(TEXTE_A), FLUIDS)
    assert (x.statut, x.origine) == ("resolue", "crossref")
    assert x.titre == "Ventilative Cooling in a School Building: Evaluation of the Measured Performances"
    assert x.auteurs == ["Hilde Breesch", "Bart Merema", "Alexis Versele"]
    assert (x.revue, x.volume, x.numero, x.article) == ("Fluids", "3", "4", "68")
    assert (x.date_publication, x.date_en_ligne, x.date_papier) == ("2018-09-23", "2018-09-23", None)
    assert x.editeur == "MDPI AG" and x.url_article == "https://www.mdpi.com/2311-5521/3/4/68"
    assert "creativecommons.org" in x.licence and x.type_document == "journal-article"
    assert not x.retractee and x.mises_a_jour == []
    c = lus(x)
    assert c[("crossref", "resume")].statut == "consulte" and c[("crossref", "resume")].caracteres > 500
    # Réponse réelle de MDPI : 403. Rien n'est contourné, et c'est dit.
    assert c[("editeur", "resume")].statut == "inaccessible" and "HTTP 403" in c[("editeur", "resume")].message
    assert c[("europepmc", "resume")].statut == "absent"


def test_doi_valide_sans_resume_crossref_l_article_est_lu_ailleurs():
    x = ref_de(sans_ia(TEXTE_C), NEJM)
    assert x.resume is None and x.editeur == "Massachusetts Medical Society" and x.date_papier == "2020-12-31"
    c = lus(x)
    assert c[("crossref", "resume")].statut == "absent" and "pas déposé de résumé" in c[("crossref", "resume")].message
    assert c[("europepmc", "resume")].statut == "consulte"
    integral = c[("europepmc", "texte_integral")]
    assert integral.statut == "consulte" and integral.caracteres > 20000 and integral.url == "https://europepmc.org/article/PMC/PMC7745181"
    assert c[("editeur", "resume")].statut == "inaccessible"


@pytest.mark.parametrize("ecrit", ["https://doi.org/10.3390/FLUIDS3040068", "http://dx.doi.org/10.3390/fluids3040068", "doi:10.3390/Fluids3040068"])
def test_doi_normalise_prefixes_et_casse(ecrit):
    assert references.normaliser_doi(ecrit) == FLUIDS
    texte = f"L’article ({ecrit}) est cité deux fois : DOI : 10.3390/fluids3040068."
    r = sans_ia(texte)
    assert [x.doi for x in r.references] == [FLUIDS]  # une seule référence, consultée une fois


def test_doi_invalide():
    texte = "Selon une étude publiée dans la revue Fluids (DOI : 10.3390), la ventilation nocturne suffit."
    r, _ = ia(texte, {"resume": "Une étude.", "affirmations": [aff("Selon une étude publiée dans la revue Fluids (DOI : 10.3390)", "reference", source=True)]})
    x = r.references[0]
    assert (x.doi, x.statut) == ("10.3390", "invalide") and "n’a pas la forme d’un DOI" in x.message
    assert point(r.affirmations[0], "doi").statut == "contredite"


def test_doi_inexistant():
    texte = "Selon l’étude (DOI : 10.9999/verifutur-inexistant), la ventilation nocturne suffit."
    r = sans_ia(texte)
    # Notice absente du registre hors ligne = registre injoignable : jamais « faux » par défaut.
    assert r.references[0].statut == "inaccessible" and "n’a pas pu être consulté" in r.references[0].message


# --------------------------------------------------------------------------- vérification bibliographique


@pytest.mark.parametrize("titre, statut", [
    ("Ventilative Cooling in a School Building: Evaluation of the Measured Performances", "confirmee"),
    ("Natural ventilation and occupant satisfaction in open-plan offices", "contredite"),
    ("Le rafraîchissement par ventilation dans un bâtiment scolaire", "non_verifiable"),  # traduction possible
])
def test_titre_compare_au_titre_officiel(titre, statut):
    texte = f"Dans l’article « {titre} » (DOI : {FLUIDS}), les auteurs étudient un bâtiment scolaire."
    r, _ = ia(texte, {"resume": "Un article.", "affirmations": [aff(f"Dans l’article « {titre} » (DOI : {FLUIDS})", "reference", source=True)]})
    p = point(r.affirmations[0], "titre")
    assert p.statut == statut and p.valeur_source == "Ventilative Cooling in a School Building: Evaluation of the Measured Performances"


def test_auteur_incorrect():
    texte = TEXTE_A.replace("Bart Merema", "Jean Dupont")
    extraction = extraction_fluids("300")
    extraction["affirmations"][1] = aff("Hilde Breesch, Jean Dupont et Alexis Versele", "identite")
    r, _ = ia(texte, extraction, jugements_fluids())
    p = point(r.affirmations[1], "auteurs")
    assert p.statut == "contredite" and "Jean Dupont" in p.explication and p.preuve.origine == "crossref"


def test_aucun_des_auteurs_cites_n_est_un_auteur():
    texte = f"Dans une étude parue dans Fluids (DOI : {FLUIDS}), Marie Curie et Jean Dupont ont mesuré le confort d’été."
    r, _ = ia(texte, {"resume": "Une étude.", "affirmations": [aff("Marie Curie et Jean Dupont", "identite")]})
    assert point(r.affirmations[0], "auteurs").statut == "contredite"


def test_A_annee_fausse_collecte_distincte_et_contenu_verifie_dans_l_article():
    r, demandes = ia(TEXTE_A, extraction_fluids("300"), jugements_fluids())
    a = {x.id: x for x in r.affirmations}
    # 300 ≠ 2018 (année de publication) ; 2017 est l'année de collecte : comparée aux mesures, pas à 2018.
    assert point(a[1], "annee_publication").statut == "contredite" and point(a[1], "annee_publication").valeur_source == "2018"
    assert point(a[4], "periode").statut == "confirmee" and "collecte" in point(a[4], "periode").explication
    # Auteurs et DOI : contrôlés séparément, dans la notice Crossref.
    assert point(a[2], "auteurs").statut == "confirmee" and point(a[1], "doi").statut == "confirmee"
    # Salles, système de refroidissement, résultat : jugés sur le résumé de l'article, citation exacte et provenance.
    for i in (3, 6, 7):
        c = point(a[i], "contenu")
        assert c.preuve.origine == "crossref" and c.preuve.champ == "Résumé de l’article (Crossref)"
        assert c.preuve.extrait in r.references[0].resume
    assert a[6].verification.statut_scientifique == "confirmee" and a[6].verification.portee == "scientifique"
    assert a[1].verification.portee == "bibliographique"
    # « deux » salles : le résumé ne donne pas le nombre → non vérifiable, sans valeur inventée.
    deux = point(a[3], "quantite")
    assert deux.statut == "non_verifiable" and deux.valeur_source is None
    d = r.fiabilite.decomposition
    assert d.references_contredites == 1 and d.scientifiques_confirmees >= 4
    assert r.fiabilite.score <= 0.6 and r.fiabilite.categorie != "bien_documente"


# --------------------------------------------------------------------------- contenu scientifique de l'article


def test_valeur_presente_dans_l_article_mais_pas_dans_crossref():
    texte = ("Dans l’essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577), "
             "l’âge médian des participants était de 52 ans.")
    extraction = {"resume": "Un essai.", "affirmations": [
        aff("Dans l’essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        {**aff("l’âge médian des participants était de 52 ans", "nombre"), "termes": ["median age", "participants"]},
    ]}
    jugements = {"verifications": [
        {"affirmation_id": 2, "statut": "confirmee", "document_id": "D1", "citation": AGE_MEDIAN, "explication": "Âge médian 52 ans."}]}
    r, demandes = ia(texte, extraction, jugements)
    # La phrase pertinente du texte intégral a bien été transmise (et rien de plus que le budget).
    transmis = [c["texte"] for d in demandes[0][1] for c in d["champs"]]
    assert any(AGE_MEDIAN in t for t in transmis)
    assert sum(len(t) for d in demandes[0][1] for c in d["champs"] if c["nom"].startswith("Texte intégral") for t in [c["texte"]]) <= verification.BUDGET_PASSAGES
    p = point(r.affirmations[1], "duree")
    assert (p.statut, p.valeur_source, p.preuve.origine) == ("confirmee", "52 years", "europepmc")
    assert p.preuve.champ.startswith("Texte intégral — Results") and p.preuve.url == "https://europepmc.org/article/PMC/PMC7745181"
    assert r.references[0].resume is None  # Crossref ne disait rien de cet âge
    # Sans IA : la même valeur est montrée avec son passage, sans être tenue pour confirmée.
    q = point(sans_ia(texte).affirmations[-1], "duree")
    assert q.statut == "non_verifiable" and q.valeur_source == "52 years" and AGE_MEDIAN in q.preuve.extrait


def test_pourcentage_contredit_par_le_texte_de_l_article():
    extraction = {"resume": "Un essai.", "affirmations": [
        aff("Selon un essai publié en 2020 dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577)", "reference", source=True),
        aff("le vaccin BNT162b2 a été efficace à 75 % pour prévenir la Covid-19", "resultat"),
    ]}
    citation = "BNT162b2 was 95% effective in preventing Covid-19 (95% credible interval, 90.3 to 97.6)"
    jugements = {"verifications": [{"affirmation_id": 2, "statut": "contredite", "document_id": "D1", "citation": citation,
                                    "explication": "95 %.", "valeurs": [{"valeur_texte": "75 %", "valeur_source": "95%", "statut": "contredite"}]}]}
    r, _ = ia(TEXTE_C, extraction, jugements)
    p = point(r.affirmations[1], "pourcentage")
    assert (p.statut, p.valeur_source) == ("contredite", "95%") and p.preuve.origine == "europepmc" and EFFICACITE in p.preuve.extrait
    # Seule affirmation scientifique, contredite : plafond « majeur » (40 %).
    assert r.fiabilite.score <= 0.4 and r.fiabilite.decomposition.plafonds[0].valeur == 0.4


def test_coincidence_de_nombre_n_est_pas_une_confirmation():
    # « 100 % » figure dans l'article (« generally 90 to 100% ») : même nombre, autre sens.
    texte = "Selon l’essai publié dans le New England Journal of Medicine (DOI : 10.1056/NEJMoa2034577), le vaccin protège 100 % des vaccinés."
    r = sans_ia(texte)
    p = next(p for a in r.affirmations for p in a.verification.points if p.aspect == "pourcentage")
    assert p.statut == "non_verifiable"


def test_article_inaccessible_rien_n_est_declare_verifie(monkeypatch):
    def refuse(url, config=None):
        return 403, "text/html", "Forbidden"

    def injoignable(doi, config=None):
        raise references.Inaccessible("délai de réponse dépassé")

    monkeypatch.setattr(contenus, "telecharger_page", refuse)
    monkeypatch.setattr(contenus, "chercher_europepmc", injoignable)
    texte = f"Selon un article de PLOS Medicine (DOI : {PLOS}), la plupart des résultats de recherche publiés sont faux."
    extraction = {"resume": "Un article.", "affirmations": [
        aff(f"Selon un article de PLOS Medicine (DOI : {PLOS})", "reference", source=True),
        aff("la plupart des résultats de recherche publiés sont faux", "resultat"),
    ]}
    r, demandes = ia(texte, extraction, {"verifications": [{"affirmation_id": 2, "statut": "confirmee", "document_id": "D1",
                                                            "citation": "most published research findings are false", "explication": "?"}]})
    c = lus(r.references[0])
    assert c[("editeur", "resume")].statut == "inaccessible" and "aucun contournement" in c[("editeur", "resume")].message
    assert c[("europepmc", "resume")].statut == "inaccessible" and "délai" in c[("europepmc", "resume")].message
    # Le titre (« Why Most Published Research Findings Are False ») n'est pas le contenu : rien n'est confirmé.
    v = r.affirmations[1].verification
    assert v.statut_scientifique == "non_verifiable" and v.centrale
    assert r.fiabilite.categorie != "bien_documente" and r.fiabilite.score <= 0.64


def test_page_de_l_editeur_lue_quand_elle_est_libre():
    texte = f"Selon un article de PLOS Medicine (DOI : {PLOS}), la plupart des résultats de recherche publiés sont faux."
    x = ref_de(sans_ia(texte), PLOS)
    c = lus(x)
    page = c[("editeur", "texte_integral")]
    assert page.statut == "consulte" and page.caracteres > 10000 and "licence libre" in page.message
    assert c[("crossref", "resume")].statut == "absent"


def test_article_retracte_ne_peut_pas_servir_de_preuve():
    texte = ("Selon une étude publiée dans The Lancet (DOI : 10.1016/S0140-6736(20)31180-6), l’hydroxychloroquine "
             "augmente la mortalité des patients hospitalisés pour la Covid-19.")
    extraction = {"resume": "Une étude.", "affirmations": [
        aff("Selon une étude publiée dans The Lancet (DOI : 10.1016/S0140-6736(20)31180-6)", "reference", source=True),
        aff("l’hydroxychloroquine augmente la mortalité des patients hospitalisés pour la Covid-19", "resultat"),
    ]}
    r, _ = ia(texte, extraction)
    x = r.references[0]
    assert x.doi == LANCET_RETRACTE and x.retractee and any(m.type == "retraction" for m in x.mises_a_jour)
    p = point(r.affirmations[0], "statut_publication")
    assert p.statut == "source_insuffisante" and "ne peut plus servir de preuve" in p.explication
    assert r.affirmations[1].verification.statut_scientifique in ("non_verifiable", "source_insuffisante")
    assert r.fiabilite.categorie != "bien_documente"


# --------------------------------------------------------------------------- erreurs et cache


@pytest.mark.parametrize("reponse, attendu", [
    (httpx.Response(429, headers={"retry-after": "1"}), "limitation du nombre de requêtes"),
    (httpx.Response(503), "HTTP 503"),
    (httpx.Response(200, content=b"pas du json"), "réponse illisible"),
])
def test_erreurs_de_l_api_crossref(monkeypatch, reponse, attendu):
    transport = httpx.MockTransport(lambda requete: reponse)
    monkeypatch.setattr(references, "client_http", lambda config, timeout=None: httpx.Client(transport=transport))
    with pytest.raises(references.Inaccessible, match=attendu):
        TELECHARGER_CROSSREF(FLUIDS, settings)


def test_delai_depasse_et_reseau(monkeypatch):
    def lent(requete):
        raise httpx.ReadTimeout("délai", request=requete)

    monkeypatch.setattr(references, "client_http", lambda config, timeout=None: httpx.Client(transport=httpx.MockTransport(lent)))
    with pytest.raises(references.Inaccessible, match="délai de réponse dépassé"):
        TELECHARGER_CROSSREF(FLUIDS, settings)


def test_limitation_crossref_rend_la_reference_non_verifiable_sans_cache(monkeypatch):
    appels = []

    def limite(doi, config=None):
        appels.append(doi)
        raise references.Inaccessible("limitation du nombre de requêtes (HTTP 429)")

    monkeypatch.setattr(references, "telecharger_crossref", limite)
    monkeypatch.setattr(references, "depuis_catalogue", lambda doi: None)
    m = references.metadonnees(FLUIDS)
    assert m.statut == "inaccessible" and "HTTP 429" in m.message
    references.metadonnees(FLUIDS)
    assert len(appels) == 2  # un échec n'est pas mis en cache : on réessaiera


def test_cache_une_seule_requete_par_doi(monkeypatch):
    appels = {"crossref": 0, "europepmc": 0}
    vrai_crossref, vrai_epmc = references.telecharger_crossref, contenus.chercher_europepmc

    def crossref(doi, config=None):
        appels["crossref"] += 1
        return vrai_crossref(doi, config)

    def epmc(doi, config=None):
        appels["europepmc"] += 1
        return vrai_epmc(doi, config)

    monkeypatch.setattr(references, "telecharger_crossref", crossref)
    monkeypatch.setattr(contenus, "chercher_europepmc", epmc)
    sans_ia(TEXTE_C)
    sans_ia(TEXTE_C.replace("75 %", "80 %"))
    assert appels == {"crossref": 1, "europepmc": 1}


# --------------------------------------------------------------------------- score


def test_D_valeur_centrale_non_verifiable_jamais_bien_documente():
    texte = ("D’après l’article publié en 2018 dans Fluids (DOI : 10.3390/fluids3040068), la température intérieure "
             "n’a jamais dépassé 26 °C dans les salles de cours.")
    extraction = {"resume": "Un article.", "affirmations": [
        aff("publié en 2018", "reference", source=True), aff("dans Fluids", "reference"), aff("DOI : 10.3390/fluids3040068", "reference"),
        aff("la température intérieure n’a jamais dépassé 26 °C dans les salles de cours", "resultat"),
    ]}
    r, _ = ia(texte, extraction, {"verifications": [{"affirmation_id": 4, "statut": "non_verifiable", "explication": "Pas de maximum."}]})
    d = r.fiabilite.decomposition
    assert d.references_confirmees >= 3 and d.scientifiques == 1 and d.centrales_non_verifiees == 1
    assert r.fiabilite.categorie == "a_verifier" and r.fiabilite.score <= 0.64
    assert any("centrale" in x for x in r.fiabilite.raisons)
    assert point(r.affirmations[3], "temperature").statut == "non_verifiable"  # absence ≠ contradiction


def test_reference_exacte_seule_ne_donne_pas_un_score_eleve():
    texte = f"Selon un article de PLOS Medicine (DOI : {PLOS}), la plupart des résultats de recherche publiés sont faux."
    r = sans_ia(texte)
    assert r.fiabilite.score <= 0.64 and r.fiabilite.categorie != "bien_documente"
    assert any("une référence valide ne suffit pas" in x for x in r.fiabilite.raisons)


def test_selection_des_passages_du_texte_integral():
    _, corps = contenus.sections_jats(XML_NEJM.read_text(encoding="utf-8"))
    integral = [(s, ph) for s, t in corps for ph in verification.decouper(t)]
    choisies = verification.selectionner(integral, "l’âge médian des participants median age participants", [])
    assert choisies and AGE_MEDIAN in choisies[0][1]
    # Des mots sans rapport ne ramènent rien.
    assert verification.selectionner(integral, "ventilation nocturne d’une école", []) == []


def test_jats_appels_de_note_retires():
    resume, corps = contenus.sections_jats(XML_NEJM.read_text(encoding="utf-8"))
    assert any(EFFICACITE in t for _, t in resume)
    assert not any("Covid-191" in t or "Covid-192" in t for _, t in corps)


def test_analyse_complete_sans_ia_reste_honnete():
    r = sans_ia(TEXTE_A)
    assert r.fiabilite.categorie != "bien_documente"
    assert any(p.statut == "contredite" and p.aspect == "annee_publication" for a in r.affirmations for p in a.verification.points)


def test_annee_de_publication_typee_date_reste_bibliographique():
    # Essai réel : le modèle type « publiée en 300 » comme une date ; elle se juge sur la notice.
    extraction = extraction_fluids("300")
    extraction["affirmations"][0] = aff("publiée en 300", "date")
    jugements = {"verifications": [{"affirmation_id": 1, "statut": "contredite", "document_id": "D1", "citation": "2018-09-23",
                                    "explication": "Publié en 2018."}]}
    r, _ = ia(TEXTE_A, extraction, jugements)
    v = r.affirmations[0].verification
    assert v.portee == "bibliographique" and v.statut_scientifique is None and not v.centrale
    assert point(r.affirmations[0], "contenu").statut == "contredite"
    assert not any("métadonnée" in x for x in r.controle.details)
