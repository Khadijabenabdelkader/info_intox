"""Domaines et musées créés à partir d'une archive (base de test mongomock).

La base de test contient le vrai catalogue (data/fiches.json) et les vrais domaines
(app/config/domaines.json), insérés par les mêmes migrations qu'en production.
Les archives sont produites par la vraie route d'analyse, avec Groq simulé.
"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas.analysis import AnalyseLlm
from app.services.groq_service import get_service_groq
from app.services.migration_domaines import CORRESPONDANCE, migrer_domaines

client = TestClient(app)
TEXTE = "Cette façade réduit la température de 8 °C dans toutes les classes."


class FauxGroq:
    modele = "faux-modele"

    def analyser(self, titre, texte):
        return AnalyseLlm.model_validate({"resume": "Résumé de test.", "affirmations": [{"enonce": texte, "extrait": texte}]})


@pytest.fixture
def archive_id():
    app.dependency_overrides[get_service_groq] = lambda: FauxGroq()
    r = client.post("/api/analyze", json={"titre": "La façade qui respire", "texte": TEXTE, "fiche_id": "facade-respirante"})
    app.dependency_overrides.clear()
    assert r.status_code == 200
    return r.json()["analyse_id"]


def demande(archive, domaine="architecture", nom="Le musée de la façade", description="Une enquête sur la promesse de la façade."):
    return {"archive_id": archive, "domaine_id": domaine, "nom": nom, "description": description}


# ---------------------------------------------------------------- migration


def test_migration_rattache_chaque_fiche_a_un_domaine_existant(base_de_test):
    domaines = {d["id"] for d in base_de_test["domaines"].find()}
    assert domaines == {"sante", "environnement", "architecture", "energie"}
    for fiche in base_de_test["fiches"].find():
        assert fiche["domaine_id"] in domaines
        assert fiche["domaine_id"] == CORRESPONDANCE[fiche["id"]][0]


def test_migration_reexecutable_sans_doublon_ni_ecrasement(base_de_test):
    base_de_test["fiches"].update_one({"id": "vaccin-arnm"}, {"$set": {"domaine_id": "energie"}})
    bilan = migrer_domaines(base_de_test, simulation=False)
    assert bilan.domaines_crees == [] and len(bilan.domaines_identiques) == 4
    assert base_de_test["domaines"].count_documents({}) == 4
    assert bilan.fiches_conflits == ["vaccin-arnm"]  # signalé, pas écrasé
    assert base_de_test["fiches"].find_one({"id": "vaccin-arnm"})["domaine_id"] == "energie"


def test_migration_signale_une_fiche_sans_correspondance(base_de_test):
    base_de_test["fiches"].insert_one({"id": "fiche-inconnue", "titre": "x", "annee": 2000, "promesse": "xxx"})
    bilan = migrer_domaines(base_de_test, simulation=False)
    assert bilan.fiches_sans_correspondance == ["fiche-inconnue"]
    assert "domaine_id" not in base_de_test["fiches"].find_one({"id": "fiche-inconnue"})
    assert bilan.fiches_sans_domaine_valide == ["fiche-inconnue"]


def test_simulation_n_ecrit_rien(base_de_test):
    base_de_test["fiches"].update_many({}, {"$unset": {"domaine_id": ""}})
    bilan = migrer_domaines(base_de_test, simulation=True)
    assert sorted(bilan.fiches_associees) == ["facade-respirante", "vaccin-arnm"]
    assert base_de_test["fiches"].count_documents({"domaine_id": {"$exists": True}}) == 0


# ---------------------------------------------------------------- API


def test_liste_des_domaines_depuis_mongodb():
    r = client.get("/api/domaines")
    assert r.status_code == 200
    corps = r.json()
    assert [d["id"] for d in corps] == ["sante", "environnement", "architecture", "energie"]
    archi = next(d for d in corps if d["id"] == "architecture")
    assert archi["fiches"] == 1 and archi["musees"] == 0


def test_fiche_servie_avec_son_domaine():
    assert client.get("/fiches/facade-respirante").json()["domaine_id"] == "architecture"


def test_creer_un_musee_depuis_une_archive(archive_id, base_de_test):
    r = client.post("/api/musees", json=demande(archive_id))
    assert r.status_code == 201
    musee = r.json()
    assert musee["domaine_id"] == "architecture" and musee["archive_id"] == archive_id
    assert musee["affichage"]["titre"] == "La façade qui respire" and musee["affichage"]["nb_affirmations"] == 1
    doc = base_de_test["musees"].find_one({"id": musee["id"]})
    assert doc["domaine_id"] == "architecture" and doc["archive_id"] == archive_id and doc["cree_le"]

    assert [m["id"] for m in client.get("/api/domaines/architecture/musees").json()] == [musee["id"]]
    assert client.get("/api/domaines/sante/musees").json() == []
    assert [m["id"] for m in client.get("/api/musees", params={"domaine_id": "architecture"}).json()] == [musee["id"]]
    detail = client.get(f"/api/musees/{musee['id']}").json()
    assert detail["domaine"]["titre"] == "Architecture" and detail["archive_disponible"] is True
    assert next(d for d in client.get("/api/domaines").json() if d["id"] == "architecture")["musees"] == 1


def test_domaine_inexistant_refuse(archive_id, base_de_test):
    r = client.post("/api/musees", json=demande(archive_id, domaine="astronomie"))
    assert r.status_code == 422 and r.json()["detail"]["code"] == "domaine_invalide"
    assert base_de_test["musees"].count_documents({}) == 0
    assert base_de_test["domaines"].count_documents({"id": "astronomie"}) == 0  # jamais créé


def test_archive_inexistante_refusee(base_de_test):
    r = client.post("/api/musees", json=demande("archive-qui-n-existe-pas"))
    assert r.status_code == 404 and r.json()["detail"]["code"] == "archive_introuvable"
    assert base_de_test["musees"].count_documents({}) == 0


def test_meme_archive_meme_domaine_refusee_mais_autre_domaine_accepte(archive_id, base_de_test):
    assert client.post("/api/musees", json=demande(archive_id)).status_code == 201
    doublon = client.post("/api/musees", json=demande(archive_id, nom="Un autre nom"))
    assert doublon.status_code == 409 and doublon.json()["detail"]["code"] == "musee_en_double"
    assert client.post("/api/musees", json=demande(archive_id, domaine="energie")).status_code == 201
    assert base_de_test["musees"].count_documents({"archive_id": archive_id}) == 2


def test_validation_nom_et_description(archive_id):
    assert client.post("/api/musees", json=demande(archive_id, nom="  ")).status_code == 422
    assert client.post("/api/musees", json=demande(archive_id, description="court")).status_code == 422


def test_musee_reste_lisible_si_l_archive_est_supprimee(archive_id):
    musee = client.post("/api/musees", json=demande(archive_id)).json()
    assert client.delete(f"/api/analyses/{archive_id}").status_code == 204
    detail = client.get(f"/api/musees/{musee['id']}").json()
    assert detail["archive_disponible"] is False and detail["affichage"]["extrait"]


def test_domaine_ou_musee_inconnu_404():
    assert client.get("/api/domaines/inconnu/musees").status_code == 404
    assert client.get("/api/musees/inconnu").status_code == 404


# ---------------------------------------------------------------- nouveau domaine (liste prédéfinie)


def test_liste_proposee_marque_les_domaines_deja_presents():
    r = client.get("/api/domaines/proposes")
    assert r.status_code == 200
    proposes = {p["titre"]: p for p in r.json()}
    assert len(proposes) == 24 and "Médecine" in proposes and "Océans" in proposes
    assert proposes["Énergie"]["existe"] is True and proposes["Énergie"]["domaine_id"] == "energie"
    assert proposes["Architecture"]["existe"] is True and proposes["Architecture"]["domaine_id"] == "architecture"
    assert proposes["Agriculture"]["existe"] is False and proposes["Agriculture"]["domaine_id"] is None


def test_ajouter_un_domaine_propose_puis_y_creer_un_musee(archive_id, base_de_test):
    r = client.post("/api/domaines", json={"titre": "Agriculture"})
    assert r.status_code == 201 and r.json()["cree"] is True
    d = r.json()["domaine"]
    assert d["id"] == "agriculture" and d["titre"] == "Agriculture" and d["fiches"] == 0 and d["musees"] == 0
    doc = base_de_test["domaines"].find_one({"id": "agriculture"}, {"_id": False})
    assert doc == {"id": "agriculture", "titre": "Agriculture", "icone": "agriculture", "ordre": 4}
    assert [x["id"] for x in client.get("/api/domaines").json()][-1] == "agriculture"
    assert next(p for p in client.get("/api/domaines/proposes").json() if p["titre"] == "Agriculture")["existe"] is True
    musee = client.post("/api/musees", json=demande(archive_id, domaine="agriculture"))
    assert musee.status_code == 201 and musee.json()["domaine_id"] == "agriculture"


def test_domaine_deja_present_renvoye_sans_doublon(base_de_test):
    assert client.post("/api/domaines", json={"titre": "Océans"}).status_code == 201
    for nom in ["Océans", "  océans ", "OCEANS", "Énergie", "energie", "Architecture"]:
        r = client.post("/api/domaines", json={"titre": nom})
        assert r.status_code == 200 and r.json()["cree"] is False, nom
    assert client.post("/api/domaines", json={"titre": "Énergie"}).json()["domaine"]["id"] == "energie"
    assert base_de_test["domaines"].count_documents({}) == 5


def test_domaine_hors_liste_refuse(base_de_test):
    for nom in ["Agriculture durable", "Astrologie", "Santé"]:
        r = client.post("/api/domaines", json={"titre": nom})
        assert r.status_code == 422 and r.json()["detail"]["code"] == "domaine_non_propose", nom
    assert client.post("/api/domaines", json={"titre": " a "}).status_code == 422
    assert base_de_test["domaines"].count_documents({}) == 4


def test_ajout_de_domaine_ne_change_pas_les_domaines_existants(base_de_test):
    avant = list(base_de_test["domaines"].find({}, {"_id": False}))
    client.post("/api/domaines", json={"titre": "Transport"})
    assert list(base_de_test["domaines"].find({"id": {"$ne": "transport"}}, {"_id": False})) == avant
    assert migrer_domaines(base_de_test, simulation=True).domaines_conflits == []
