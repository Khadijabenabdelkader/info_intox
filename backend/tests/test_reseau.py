"""Tests d'intégration RÉELS : vraie API Crossref, vrai registre doi.org, vraie API Europe PMC,
vraies pages d'éditeurs. Ils ne tournent qu'à la demande, séparément des tests hors ligne :

    VERIFUTUR_RESEAU=1 .venv/Scripts/python -m pytest tests/test_reseau.py -v

Seuls des DOI sont transmis. Les résultats dépendent de services extérieurs : un échec peut
venir du réseau ou d'un changement chez l'éditeur, pas forcément du code.
"""

import os

import pytest

from app.config import settings
from app.schemas.analysis import AnalyzeRequest
from app.services import contenus, references, regles
from app.services.analysis_service import construire_rapport

pytestmark = [
    pytest.mark.reseau,
    pytest.mark.skipif(os.getenv("VERIFUTUR_RESEAU") != "1", reason="test réseau réel : lancer avec VERIFUTUR_RESEAU=1"),
]

FLUIDS = "10.3390/fluids3040068"
NEJM = "10.1056/nejmoa2034577"
TEXTE_A = (
    "Dans une étude publiée en 300 dans la revue Fluids (DOI : 10.3390/fluids3040068), Hilde Breesch, Bart Merema "
    "et Alexis Versele ont évalué le confort d’été dans deux salles de cours de la KU Leuven à Gand. Durant la saison "
    "de rafraîchissement de 2017, ils ont suivi les températures intérieures, l’occupation et l’ouverture des fenêtres. "
    "Le bâtiment combinait ventilation naturelle nocturne et refroidissement évaporatif indirect. Les chercheurs ont "
    "observé un bon confort thermique en été, sauf pendant les vagues de chaleur ou les périodes de forte occupation."
)


@pytest.fixture(autouse=True)
def caches_vides():
    references.vider_cache()
    contenus.vider_cache()
    yield
    references.vider_cache()
    contenus.vider_cache()


def test_crossref_reel_notice_fluids():
    notice = references.telecharger_crossref(FLUIDS, settings)
    assert notice is not None and notice["DOI"].lower() == FLUIDS
    m = references.depuis_crossref(notice)
    assert m.titre == "Ventilative Cooling in a School Building: Evaluation of the Measured Performances"
    assert m.annee_publication == 2018 and m.revue == "Fluids" and m.editeur == "MDPI AG"
    assert [a.split()[-1] for a in m.auteurs] == ["Breesch", "Merema", "Versele"]
    assert m.resume and "cooling season of 2017" in m.resume


def test_crossref_reel_doi_inexistant():
    m = references.metadonnees("10.9999/verifutur-doi-inexistant-2046", settings)
    assert m.statut == "introuvable"


def test_crossref_reel_doi_ecrit_comme_une_adresse():
    m = references.metadonnees("https://doi.org/10.1056/NEJMoa2034577", settings)
    assert m.statut == "resolue" and m.annee_publication == 2020 and m.resume is None


def test_europepmc_reel_texte_integral_en_acces_libre():
    sources = contenus.europepmc(NEJM, settings)
    integral = next(s for s in sources if s.nature == "texte_integral")
    assert integral.statut == "consulte"
    assert any("The median age was 52 years" in t for _, t in integral.sections)  # corps (Results), absent du résumé


def test_page_editeur_reelle_sans_contournement():
    m = references.metadonnees(FLUIDS, settings)
    s = contenus.page_editeur(m, settings)
    # Selon l'éditeur : lue (accès autorisé) ou refusée (rapportée telle quelle, jamais contournée).
    assert s.statut in ("consulte", "inaccessible", "absent") and s.message and s.url == m.url_article


def test_analyse_reelle_du_texte_A_sans_ia():
    r = construire_rapport(AnalyzeRequest(texte=TEXTE_A), regles.analyser(TEXTE_A), "règles locales", 0, mode="regles")
    ref = r.references[0]
    assert ref.statut == "resolue" and ref.origine == "crossref" and ref.annee_publication == 2018
    points = [p for a in r.affirmations for p in a.verification.points]
    assert any(p.aspect == "annee_publication" and p.statut == "contredite" and p.valeur_source == "2018" for p in points)
    assert any(p.aspect == "periode" and p.statut == "confirmee" for p in points)  # 2017 = collecte
    assert r.fiabilite.categorie != "bien_documente"


def test_crossref_reel_reference_sans_doi_identifiee():
    from app.services import sources

    sources.vider_cache()
    texte = ("Dans une étude publiée en 2018 dans la revue Fluids, Hilde Breesch, Bart Merema et Alexis Versele ont évalué "
             "le confort d’été dans des salles de cours.")
    (c,) = sources.citations(texte, [])
    ident = sources.identifier_citation(c, settings)
    assert ident.doi == FLUIDS and "Breesch" in ident.explication


def test_europepmc_reel_pmid_vers_doi():
    from app.services import sources

    assert sources.identifier_adresse("https://pubmed.ncbi.nlm.nih.gov/33301246/", settings).doi == NEJM
