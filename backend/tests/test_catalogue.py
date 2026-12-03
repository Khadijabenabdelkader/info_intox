"""Catalogue servi depuis MongoDB : migration complète, champs conservés, relations intactes.

La base est la base mongomock du conftest, remplie par la vraie migration à partir du
vrai data/fiches.json. Les écritures supplémentaires de ces tests restent en mémoire.
"""

import json
from copy import deepcopy

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.config import settings
from app.main import app
from app.services import base_donnees, collection
from app.services.migration import migrer

client = TestClient(app)
JSON = json.loads((settings.data_dir / "fiches.json").read_text("utf-8"))
VACCIN = "vaccin-arnm"
ATTENDU = {
    "vaccin-arnm-95": "polack-2020-nejm-efficacite",
    "vaccin-arnm-100": "polack-2020-nejm-pas-100",
    "vaccin-arnm-transmission": "polack-2020-nejm-transmission",
}


def test_migration_complete(base_de_test):
    """Nombre de fiches, d'affirmations et de sources identiques au JSON ; documents identiques."""
    docs = list(base_de_test["fiches"].find({}, {"_id": False, "_meta": False}))
    assert len(docs) == len(JSON)
    assert sum(len(d["affirmations"]) for d in docs) == sum(len(f["affirmations"]) for f in JSON)
    assert sum(len(d["sources"]) for d in docs) == sum(len(f["sources"]) for f in JSON)
    par_id = {d["id"]: d for d in docs}
    for f in JSON:
        assert par_id[f["id"]] == f  # tous les champs, y compris lieu, résumé, thèmes…


def test_migration_reexecutable_sans_doublon(base_de_test):
    bilan = migrer(base_de_test, settings.data_dir / "fiches.json", simulation=False)
    assert bilan.creees == [] and sorted(bilan.identiques) == sorted(f["id"] for f in JSON)
    assert base_de_test["fiches"].count_documents({}) == len(JSON)


def test_migration_ne_remplace_pas_une_fiche_modifiee_sans_accord(base_de_test):
    base_de_test["fiches"].update_one({"id": VACCIN}, {"$set": {"titre": "Titre corrigé dans la base"}})
    bilan = migrer(base_de_test, settings.data_dir / "fiches.json", simulation=False)
    assert bilan.conflits == [VACCIN]
    assert base_de_test["fiches"].find_one({"id": VACCIN})["titre"] == "Titre corrigé dans la base"
    migrer(base_de_test, settings.data_dir / "fiches.json", simulation=False, ecraser=True)
    assert base_de_test["fiches"].find_one({"id": VACCIN})["titre"] == next(f["titre"] for f in JSON if f["id"] == VACCIN)


def test_migration_ne_supprime_rien_et_simulation_n_ecrit_rien(base_de_test):
    base_de_test["fiches"].insert_one({**deepcopy(JSON[0]), "id": "fiche-hors-json", "affirmations": [], "sources": []})
    bilan = migrer(base_de_test, settings.data_dir / "fiches.json", simulation=True)
    assert bilan.hors_fichier == ["fiche-hors-json"]
    assert base_de_test["fiches"].find_one({"id": "fiche-hors-json"}) is not None


def test_migration_refuse_un_fichier_invalide(tmp_path, base_de_test):
    fichier = tmp_path / "fiches.json"
    fichier.write_text(json.dumps(JSON[0]), "utf-8")  # racine objet : invalide
    with pytest.raises(ValueError, match="doit contenir une liste de fiches"):
        migrer(base_de_test, fichier, simulation=False)
    cassees = deepcopy(JSON)
    cassees[0]["sources"][0]["affirmation_id"] = "affirmation-absente"
    fichier.write_text(json.dumps(cassees), "utf-8")
    with pytest.raises(ValueError):
        migrer(base_de_test, fichier, simulation=False)
    assert base_de_test["fiches"].count_documents({}) == len(JSON)  # rien n'a été écrit


def test_index_unique_sur_les_fiches(base_de_test):
    index = base_de_test["fiches"].index_information()
    assert index["id_unique"]["unique"] is True


def test_get_fiches_transmet_tous_les_champs():
    fiches = client.get("/fiches").json()
    assert [f["id"] for f in fiches] == [f["id"] for f in JSON]  # ordre du catalogue conservé
    vaccin = next(f for f in fiches if f["id"] == VACCIN)
    attendu = next(f for f in JSON if f["id"] == VACCIN)
    for champ in ("lieu", "inventaire", "themes", "resume", "illustration", "fictif", "invention_2046", "existe_deja", "objet"):
        assert vaccin[champ] == attendu[champ], champ
    assert "_id" not in vaccin and "_meta" not in vaccin


def test_get_fiche_par_id_et_404():
    assert client.get(f"/fiches/{VACCIN}").json()["id"] == VACCIN
    assert client.get("/fiches/inexistante").status_code == 404


def test_toutes_les_affirmations_et_leurs_sources():
    fiche = client.get(f"/fiches/{VACCIN}").json()
    assert [a["id"] for a in fiche["affirmations"]] == list(ATTENDU)
    for aff, source in ATTENDU.items():
        assert [s["id"] for s in fiche["sources"] if s["affirmation_id"] == aff] == [source]


def test_relations_affirmation_id_valides():
    for f in client.get("/fiches").json():
        ids = {a["id"] for a in f["affirmations"]}
        assert all(s["affirmation_id"] in ids for s in f["sources"])


def test_aucun_doublon():
    fiches = client.get("/fiches").json()
    for nom, valeurs in (
        ("fiches", [f["id"] for f in fiches]),
        ("affirmations", [a["id"] for f in fiches for a in f["affirmations"]]),
        ("sources", [s["id"] for f in fiches for s in f["sources"]]),
    ):
        assert len(valeurs) == len(set(valeurs)), nom


@pytest.mark.parametrize("aff, source", ATTENDU.items())
def test_carte_des_preuves_par_affirmation(aff, source):
    carte = client.get(f"/api/evidence/{aff}").json()
    assert carte["affirmation"]["id"] == aff and [s["id"] for s in carte["sources"]] == [source]


def test_modification_dans_mongodb_servie_aussitot(base_de_test):
    base_de_test["fiches"].update_one({"id": VACCIN}, {"$push": {"affirmations": {"id": "vaccin-arnm-ajout", "texte": "Affirmation ajoutée en base.", "preuve_attendue": []}}})
    assert "vaccin-arnm-ajout" in [a["id"] for a in client.get(f"/fiches/{VACCIN}").json()["affirmations"]]


def test_fiche_invalide_en_base_erreur_explicite(base_de_test):
    base_de_test["fiches"].update_one({"id": VACCIN}, {"$set": {"sources.0.affirmation_id": "inconnue"}})
    r = client.get(f"/fiches/{VACCIN}")
    assert r.status_code == 500 and r.json()["detail"]["code"] == "catalogue_invalide"


def test_base_inaccessible_erreur_503_sans_repli(monkeypatch):
    def panne():
        raise ServerSelectionTimeoutError("injoignable")
    monkeypatch.setattr(collection, "base", panne)
    r = client.get("/fiches")
    assert r.status_code == 503 and r.json()["detail"]["code"] == "base_indisponible"


def test_sante_signale_la_base():
    corps = client.get("/sante").json()
    assert corps["base"]["ok"] is True and corps["base"]["fiches"] == len(JSON)
    assert "mongodb" not in json.dumps(corps).lower()  # jamais l'adresse de connexion


def test_l_application_ne_lit_plus_fiches_json(monkeypatch):
    """Le fichier rendu illisible, toutes les routes du catalogue fonctionnent encore."""
    import pathlib

    vraie_lecture = pathlib.Path.read_text

    def interdit(self, *a, **k):
        if self.name == "fiches.json":
            raise AssertionError("l'application ne doit plus lire fiches.json")
        return vraie_lecture(self, *a, **k)

    monkeypatch.setattr(pathlib.Path, "read_text", interdit)
    assert client.get("/fiches").status_code == 200
    assert client.get(f"/fiches/{VACCIN}").status_code == 200
    assert client.get("/api/evidence").status_code == 200
    assert client.get("/api/evidence/vaccin-arnm-100").status_code == 200
