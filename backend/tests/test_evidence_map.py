"""Evidence Map : données réelles (sources des fiches, data/fiches.json) et logique d'évaluation.

Les sources construites dans `_source()` et les fichiers écrits dans tmp_path sont des
données de test, jamais servies au visiteur : elles vérifient le calcul et les garde-fous.
"""

import json

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import settings
from app.main import app
from app.schemas.analysis import AnalyseLlm
from app.schemas.evidence import Source
from app.services import collection, evidence_service
from app.services.groq_service import get_service_groq
from app.services.math_engine import evaluer_preuves

client = TestClient(app)
PROMESSE = "Cette façade réduit la température de 8 °C dans toutes les classes."


def _source(**kw) -> Source:
    base = dict(
        id="test", affirmation_id="facade-respirante-8c", type="context", titre="Source de test",
        editeur="Test", url="https://example.org/test", extraits=["Mesuré par 12 capteurs dans 6 classes."],
        etablit="Test.", n_etablit_pas="Test.",
    )
    base.update(kw)
    return Source.model_validate(base)


def _analyser(texte: str, fiche_id: str | None) -> dict:
    """POST /api/analyze avec un Groq simulé qui extrait le texte entier comme une affirmation."""

    class FauxGroq:
        modele = "faux"

        def analyser(self, titre, t):
            return AnalyseLlm.model_validate({
                "resume": "…",
                "affirmations": [{"enonce": texte, "extrait": texte}],
            })

    app.dependency_overrides[get_service_groq] = lambda: FauxGroq()
    try:
        return client.post("/api/analyze", json={"texte": texte, "fiche_id": fiche_id}).json()
    finally:
        app.dependency_overrides.clear()


# --------------------------------------------------------------------------- données réelles


def test_base_de_sources_valide_et_reelle():
    sources = [s for f in collection.toutes() for s in f.sources]
    assert sources, "au moins une source vérifiée"
    for s in sources:
        assert str(s.url).startswith("https://")
        assert all(e.strip() for e in s.extraits)
        assert s.consulte_le, "chaque source porte sa date de consultation"


def test_cas_facade_reste_promesse_non_verifiee():
    r = client.get("/api/evidence/facade-respirante")
    assert r.status_code == 200
    c = r.json()
    assert c["affirmation"]["fiche_id"] == "facade-respirante"
    assert c["evaluation"]["statut"] == "non_verifiee"
    assert c["evaluation"]["statut_libelle"] == "Promesse non vérifiée"
    assert c["evaluation"]["libelle"] == "0/3 éléments documentés"
    assert c["evaluation"]["sources_directes"] == 0
    assert c["evaluation"]["sources_ecartees"] == len(c["sources"])
    assert c["repartition"]["context"] >= 1 and c["repartition"]["support"] == 0
    assert any("principe scientifique ne prouve pas" in lim for lim in c["synthese"]["limites"])
    assert c["synthese"]["a_verifier"], "le protocole attendu doit être rappelé"


def test_liste_et_404():
    assert client.get("/api/evidence").json()[0]["id"] == "facade-respirante"
    assert client.get("/api/evidence/inconnue").status_code == 404
    # Compatibilité : l'identifiant d'affirmation mène à la même carte.
    assert client.get("/api/evidence/facade-respirante-8c").json()["affirmation"]["fiche_id"] == "facade-respirante"


# --------------------------------------------------------------------------- logique du moteur


def test_contexte_ne_compte_jamais_comme_preuve():
    ev = evaluer_preuves([_source(type="context"), _source(id="t2", type="insufficient")])
    assert ev.score == 0 and ev.statut == "non_verifiee" and ev.sources_ecartees == 2


def test_mesure_directe_complete_etaye():
    ev = evaluer_preuves([_source(
        type="support", directe=True,
        methode="Mesuré par 12 capteurs", portee="dans 6 classes",
    )])
    assert ev.libelle == "3/3 éléments documentés" and ev.statut == "etayee"


def test_mesure_directe_sans_methode_ni_portee_reste_partielle():
    ev = evaluer_preuves([_source(type="support", directe=True)])
    assert ev.score == 1 and ev.statut == "partiellement_etayee"


def test_soutien_et_contradiction_donnent_preuves_contradictoires():
    ev = evaluer_preuves([
        _source(type="support", directe=True),
        _source(id="t2", type="contradiction", directe=True),
    ])
    assert ev.statut == "contestee"


def test_garde_fous_du_jeu_de_donnees():
    with pytest.raises(ValidationError):
        _source(type="support")  # un soutien doit être une mesure directe
    with pytest.raises(ValidationError):
        _source(type="context", methode="Mesuré")  # le contexte ne documente pas la méthode
    with pytest.raises(ValidationError):
        _source(type="support", directe=True, methode="phrase absente des extraits")
    with pytest.raises(ValidationError):
        _source(url="pas-une-url")


# --------------------------------------------------------------------------- chargeur unique de fiches.json


def _fiche_de_test(**kw) -> dict:
    f = {
        "id": "test", "titre": "Fiche de test", "annee": 2046, "promesse": "Promesse de test.",
        "affirmations": [{"id": "test-a1", "texte": "Promesse de test."}],
        "sources": [{
            "id": "s1", "affirmation_id": "test-a1", "type": "context", "titre": "Source de test",
            "editeur": "Test", "url": "https://example.org/test", "extraits": ["Extrait."],
            "etablit": "Test.", "n_etablit_pas": "Test.",
        }],
    }
    f.update(kw)
    return f


def test_chargeur_refuse_un_affirmation_id_inconnu(tmp_path):
    fiche = _fiche_de_test()
    fiche["sources"][0]["affirmation_id"] = "affirmation-absente"
    chemin = tmp_path / "fiches.json"
    chemin.write_text(json.dumps([fiche]), "utf-8")
    with pytest.raises(ValidationError, match="affirmation inconnue"):
        collection.charger(chemin)


def test_chargeur_refuse_un_id_de_source_en_double(tmp_path):
    a, b = _fiche_de_test(), _fiche_de_test(id="test-2", affirmations=[{"id": "test-b1", "texte": "Autre."}])
    b["sources"][0]["affirmation_id"] = "test-b1"  # même id de source « s1 » dans deux fiches
    chemin = tmp_path / "fiches.json"
    chemin.write_text(json.dumps([a, b]), "utf-8")
    with pytest.raises(ValidationError, match="source en double"):
        collection.charger(chemin)


def test_chargeur_accepte_le_fichier_reel():
    assert collection.charger(settings.data_dir / "fiches.json").fiches[0].id == "facade-respirante"


# --------------------------------------------------------------------------- rattachement au Truth Scanner


def test_rattachement_deterministe():
    assert evidence_service.rattacher([(1, PROMESSE)], "facade-respirante")[0].reference_id == "facade-respirante"
    # Texte libre : la règle « même chiffre + mots-clés ».
    assert evidence_service.rattacher([(1, PROMESSE)], None)[0].reference_id == "facade-respirante"
    assert evidence_service.rattacher([(1, PROMESSE.replace("8", "5"))], None) == []  # autre valeur
    assert evidence_service.rattacher([(1, "Les toits végétalisés rafraîchissent les écoles.")], None) == []


def test_analyse_inclut_les_preuves():
    r = _analyser(PROMESSE, "facade-respirante")
    assert r["preuves"][0]["affirmation_id"] == 1
    assert r["preuves"][0]["statut_libelle"] == "Promesse non vérifiée"
    assert r["preuves"][0]["reference_id"] == "facade-respirante"


def test_fiche_id_lie_la_facade_meme_si_la_promesse_est_reformulee_sans_chiffre():
    reformulee = "Grâce à cette façade, il fait beaucoup plus frais dans les salles de classe."
    avec_fiche = _analyser(reformulee, "facade-respirante")
    assert avec_fiche["preuves"][0]["reference_id"] == "facade-respirante"
    assert avec_fiche["preuves"][0]["statut_libelle"] == "Promesse non vérifiée"
    assert avec_fiche["preuves"][0]["libelle"] == "0/3 éléments documentés"
    assert "fiche" in avec_fiche["preuves"][0]["raison"]
    # Sans fiche_id, la même phrase n'a ni le chiffre ni assez de mots-clés : aucun lien.
    assert _analyser(reformulee, None)["preuves"] == []
