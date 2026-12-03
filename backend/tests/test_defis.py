"""Générateur de défis de L'Architecte de la vérité — sans appel réseau.

Groq est remplacé par `FauxGroq`, qui rejoue des réponses écrites ici. Ces réponses
sont des données de test : elles servent à vérifier que le serveur refuse tout ce qui
n'est pas fidèle au dossier, et n'atteignent jamais un visiteur.
"""

import json
from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.config import Settings
from app.main import app
from app.services import collection
from app.services.defis_service import ServiceDefis, get_service_defis, valider_variante, VarianteRefusee, zone_attendue
from app.services.groq_service import ErreurAnalyse

client = TestClient(app)
FICHE, AFF = "facade-respirante", "facade-respirante-8c"
# Sources réelles de la façade, lues dans les données (et non recopiées ici).
SOURCES = [s["id"] for f in json.loads((settings.data_dir / "fiches.json").read_text("utf-8")) if f["id"] == FICHE for s in f["sources"]]


def variante_valide(**modifs) -> dict:
    v = {
        "fiche_id": FICHE,
        "affirmation_id": AFF,
        "titre": "Le dossier de la façade",
        "contexte": "Vous êtes archiviste du musée. Un dossier oublié décrit une façade dont la promesse attend encore son examen.",
        "question": "Quelles pièces permettraient réellement de vérifier cette promesse ?",
        "difficulte": "debutant",
        "consigne": "Lisez chaque fragment : ce qu’il examine, et ce qu’il ne dit pas.",
        "indices": ["Demandez-vous si la source parle de cette façade précise.", ""],
        "fragments": [
            {"source_id": s, "formulation": f"Une source du dossier qui examine un principe de refroidissement ({i}).", "indice": "Regardez sa portée."}
            for i, s in enumerate(SOURCES, 1)
        ],
        "message_intro": "L’enquête commence : trois pièces vous attendent dans la chambre.",
        "message_final": "Votre architecture est construite : le laboratoire va la comparer au dossier.",
        "limites_donnees": "",
    }
    v.update(modifs)
    return v


class FauxGroq:
    """Rejoue une suite de réponses (texte JSON) ou d'exceptions, et compte les appels."""

    def __init__(self, *reponses):
        self.reponses = list(reponses)
        self.appels = 0
        self.derniers_messages: list = []

    def completer_json(self, messages, **options):
        self.appels += 1
        self.derniers_messages = messages
        self.options = options
        r = self.reponses.pop(0) if len(self.reponses) > 1 else self.reponses[0]
        if isinstance(r, Exception):
            raise r
        return r if isinstance(r, str) else json.dumps(r, ensure_ascii=False)


def service(faux: FauxGroq, **config) -> ServiceDefis:
    s = ServiceDefis(groq=faux, config=Settings(**config) if config else Settings())
    app.dependency_overrides[get_service_defis] = lambda: s
    return s


@pytest.fixture(autouse=True)
def nettoyer():
    yield
    app.dependency_overrides.clear()


def demander(**corps):
    return client.post("/api/defis/variante", json={"fiche_id": FICHE, "affirmation_id": AFF, "difficulte": "debutant", **corps})


# ------------------------------------------------------------------ génération et validation


def test_variante_valide():
    faux = FauxGroq(variante_valide())
    service(faux)
    r = demander()
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["origine"] == "generation" and v["modele"] == "openai/gpt-oss-20b"
    assert [f["source_id"] for f in v["fragments"]] == SOURCES == v["source_ids"]
    assert v["indices"] == ["Demandez-vous si la source parle de cette façade précise."]  # indice vide retiré
    # Classement déterministe : les trois sources de la façade sont insuffisantes (B)
    assert v["classification_attendue"] == {s: "B" for s in SOURCES}
    # Sortie structurée stricte, identifiants imposés par énumération
    schema = faux.options["schema"]
    assert faux.options["modele"] == "openai/gpt-oss-20b"
    assert schema["properties"]["fragments"]["items"]["properties"]["source_id"]["enum"] == SOURCES
    assert schema["additionalProperties"] is False


def test_le_prompt_ne_demande_jamais_de_classer():
    faux = FauxGroq(variante_valide())
    service(faux)
    demander()
    systeme, dossier = faux.derniers_messages[0]["content"], faux.derniers_messages[1]["content"]
    assert "Ne révèle jamais où classer une source" in systeme
    assert "<dossier>" in dossier and '"zone"' not in dossier and "score" not in dossier.lower()
    # Seules les informations nécessaires : aucune adresse de document, aucun visiteur
    assert "https://" not in dossier


def test_source_inventee_puis_corrigee():
    inventee = variante_valide()
    inventee["fragments"][0]["source_id"] = "etude-imaginaire-2045"
    faux = FauxGroq(inventee, variante_valide())
    service(faux)
    r = demander()
    assert r.status_code == 200 and faux.appels == 2
    assert "etude-imaginaire-2045" not in r.text
    assert "refusée par le laboratoire" in faux.derniers_messages[-1]["content"] and len(faux.derniers_messages) == 3


def test_deux_reponses_invalides_aucun_defi_montre():
    faux = FauxGroq("ceci n'est pas du JSON", {"fiche_id": FICHE})
    service(faux)
    r = demander()
    assert r.status_code == 503 and r.json()["detail"]["code"] == "variante_refusee"
    assert faux.appels == 2  # une seule nouvelle tentative


def test_source_ajoutee_ou_oubliee_refusee():
    base = variante_valide()
    ajout = deepcopy(base)
    ajout["fragments"].append({"source_id": SOURCES[0], "formulation": "Une copie du premier fragment, en double.", "indice": ""})
    oubli = deepcopy(base)
    oubli["fragments"].pop()
    for brut in (ajout, oubli):
        with pytest.raises(VarianteRefusee):
            valider_variante(brut, *_dossier(), "debutant", 8)


@pytest.mark.parametrize(
    "champ, texte, motif",
    [
        ("contexte", "Une étude de 2039 a déjà mesuré la façade dans douze écoles.", "nombre absent"),
        ("message_final", "La façade est prouvée : elle refroidit les classes.", "verdict"),
        ("message_final", "L’affirmation est fausse.", "verdict"),
        ("contexte", "Selon un texte, « la façade baisse la température de 12 degrés » sans discussion.", "nombre absent"),
        ("question", "Consultez https://exemple.org pour trancher : où est la vérité ?", "lien"),
        ("consigne", "Rangez la source encyclopédique dans la zone B, puis les autres.", "zone"),
        ("contexte", "The building is cooled at night and this keeps the classrooms cool during the day.", "anglais"),
        ("contexte", "La promesse a été portée, testée, et finalement acceptée comme une innovation.", "absent du dossier"),
        ("message_final", "Interrogez ensuite les témoignages de ceux qui ont participé aux essais.", "absent du dossier"),
        ("message_final", "Consultez les rapports d’ingénierie pour compléter le fil.", "absent du dossier"),
        ("contexte", "La façade a été installée dans plusieurs écoles.", "absent du dossier"),
        ("message_intro", "Bienvenue : vous allez découvrir un dispositif qui a transformé nos salles de classe.", "effet de l'invention"),
        ("contexte", "Cette façade a réduit la chaleur des classes pendant tout l’été.", "effet de l'invention"),
    ],
)
def test_garde_fous_du_contenu(champ, texte, motif):
    with pytest.raises(VarianteRefusee) as e:
        valider_variante(variante_valide(**{champ: texte}), *_dossier(), "debutant", 8)
    assert any(motif in m for m in e.value.motifs), e.value.motifs


def test_formulations_prudentes_acceptees():
    """Les tournures prudentes, interrogatives ou négatives ne sont pas des verdicts."""
    v = variante_valide(
        contexte="Rien n’est encore prouvé : la promesse de 8 °C dans toutes les classes reste à vérifier.",
        question="La baisse annoncée est-elle démontrée par une mesure directe ?",
        message_final="Une absence de preuve ne signifie pas que la promesse est fausse. Aucun essai sur cette façade ne figure au dossier.",
        consigne="Si la façade avait été testée, quelles mesures faudrait-il trouver ?",
    )
    valider_variante(v, *_dossier(), "debutant", 8)


def test_identifiants_modifies_refuses():
    for modifs in ({"fiche_id": "autre-fiche"}, {"affirmation_id": "autre"}, {"difficulte": "expert"}):
        with pytest.raises(VarianteRefusee):
            valider_variante(variante_valide(**modifs), *_dossier(), "debutant", 8)


def test_champs_inconnus_refuses():
    with pytest.raises(VarianteRefusee):
        valider_variante(variante_valide(reponse_attendue={"x": "A"}), *_dossier(), "debutant", 8)


# ------------------------------------------------------------------ dossier introuvable ou incomplet


def test_fiche_ou_affirmation_inexistantes():
    faux = FauxGroq(variante_valide())
    service(faux)
    assert client.post("/api/defis/variante", json={"fiche_id": "inconnue", "affirmation_id": AFF, "difficulte": "expert"}).json()["detail"]["code"] == "fiche_inconnue"
    assert demander(affirmation_id="inconnue").json()["detail"]["code"] == "affirmation_inconnue"
    assert faux.appels == 0  # aucune génération pour un dossier inexistant


def test_fiche_avec_peu_de_sources(base_de_test):
    donnees = json.loads((settings.data_dir / "fiches.json").read_text("utf-8"))
    mince = deepcopy(donnees[0])
    mince.update(id="fiche-mince", sources=[s for s in mince["sources"] if s["type"] == "insufficient"])
    vide = deepcopy(donnees[0])
    vide.update(id="fiche-vide", sources=[])
    for f in (mince, vide):
        f["affirmations"][0]["id"] = f"{f['id']}-aff"
        for s in f["sources"]:
            s["affirmation_id"] = f["affirmations"][0]["id"]
            s["id"] = f"{f['id']}-{s['id']}"
    base_de_test["fiches"].insert_many([mince, vide])  # base de test en mémoire uniquement

    une = variante_valide(fiche_id="fiche-mince", affirmation_id="fiche-mince-aff", difficulte="expert", limites_donnees="Le dossier ne compte qu’une seule source.")
    une["fragments"] = [{"source_id": "fiche-mince-breesch-2018-ventilative-cooling-school", "formulation": "Une étude de bâtiment scolaire, seule pièce du dossier.", "indice": ""}]
    service(FauxGroq(une))
    r = client.post("/api/defis/variante", json={"fiche_id": "fiche-mince", "affirmation_id": "fiche-mince-aff", "difficulte": "expert"})
    assert r.status_code == 200, r.text
    assert len(r.json()["fragments"]) == 1 and r.json()["limites_donnees"]

    r = client.post("/api/defis/variante", json={"fiche_id": "fiche-vide", "affirmation_id": "fiche-vide-aff", "difficulte": "expert"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "donnees_insuffisantes"


# ------------------------------------------------------------------ Groq lent ou indisponible


@pytest.mark.parametrize("erreur", [
    ErreurAnalyse(504, "delai_depasse", "Trop long."),
    ErreurAnalyse(502, "ia_injoignable", "Injoignable."),
    ErreurAnalyse(503, "ia_non_configuree", "Clé absente."),
])
def test_groq_lent_ou_indisponible(erreur):
    faux = FauxGroq(erreur)
    service(faux)
    r = demander()
    assert r.status_code == 503 and r.json()["detail"]["code"] == "ia_indisponible"
    assert faux.appels == 1  # pas de nouvelle tentative sur une panne


def test_delai_maximal_transmis():
    faux = FauxGroq(variante_valide())
    service(faux, groq_timeout_defis=7.5)
    demander()
    assert faux.options["timeout"] == 7.5


# ------------------------------------------------------------------ cache et limite


def test_cache_et_autre_variante():
    faux = FauxGroq(variante_valide())
    service(faux)
    premiere = demander().json()
    assert demander().json()["origine"] == "cache" and faux.appels == 1  # même variante resservie
    autre = demander(deja_vues=[premiere["id"]]).json()
    assert autre["id"] != premiere["id"] and faux.appels == 2  # le visiteur l'a déjà jouée : nouvelle génération
    # le scénario déjà joué n'est pas reproposé
    assert autre["scenario"] != premiere["scenario"]
    # Chaque niveau a son propre cache : une demande « expert » déclenche sa propre génération
    service(FauxGroq(variante_valide(difficulte="expert")))
    assert demander(difficulte="expert").json()["origine"] == "generation"


def test_limite_de_generations():
    faux = FauxGroq(variante_valide())
    service(faux, defis_limite_generations=1)
    v = demander().json()
    # La limite est atteinte : le cache est resservi plutôt qu'une nouvelle génération
    r = demander(deja_vues=[v["id"]])
    assert r.status_code == 200 and r.json()["origine"] == "cache" and faux.appels == 1
    # Sans rien en cache pour ce niveau : refus propre, le jeu reprend le défi classique
    r = demander(difficulte="intermediaire")
    assert r.status_code == 429 and r.json()["detail"]["code"] == "limite_atteinte"


# ------------------------------------------------------------------ vérité scientifique invariante


def test_reponses_identiques_quel_que_soit_le_scenario():
    classements = set()
    for scenario in ["enquete_scientifique", "mission_archives", "investigation_historique", "affirmation_controversee", "defi_expert", "enquete_chronometree"]:
        service(FauxGroq(variante_valide()))
        v = demander(scenario=scenario).json()
        assert v["scenario"] == scenario
        classements.add(json.dumps(v["classification_attendue"], sort_keys=True))
    assert len(classements) == 1


def test_regle_deterministe_identique_au_jeu():
    """Même table que frontend/src/components/defi/architecte.ts."""
    fiche = collection.par_id(FICHE)
    base = fiche.sources[0]
    cas = {("support", True): "A", ("contradiction", True): "C", ("context", False): "B", ("insufficient", False): "B"}
    for (type_, directe), zone in cas.items():
        s = base.model_copy(update={"type": type_, "directe": directe})
        assert zone_attendue(s) == zone


def test_le_catalogue_n_est_jamais_modifie(base_de_test):
    """Une génération ne touche ni la collection « fiches », ni le fichier source."""
    chemin = settings.data_dir / "fiches.json"
    avant_fichier = chemin.read_bytes()
    avant_base = list(base_de_test["fiches"].find({}, {"_id": False}))
    service(FauxGroq(variante_valide()))
    demander()
    assert chemin.read_bytes() == avant_fichier
    assert list(base_de_test["fiches"].find({}, {"_id": False})) == avant_base


def _dossier():
    fiche = collection.par_id(FICHE)
    aff = fiche.affirmations[0]
    return fiche, aff, [s for s in fiche.sources if s.affirmation_id == aff.id]


def test_quota_momentane_une_seule_attente():
    """Quota Groq atteint avec un court délai annoncé : une attente, puis la génération reprend."""
    faux = FauxGroq(ErreurAnalyse(429, "trop_de_demandes", "Quota.", attente=1.4), variante_valide())
    s = service(faux)
    attentes: list[float] = []
    s._attendre = attentes.append
    r = demander()
    assert r.status_code == 200 and faux.appels == 2 and attentes and attentes[0] < 2


def test_quota_long_pas_d_attente():
    faux = FauxGroq(ErreurAnalyse(429, "trop_de_demandes", "Quota.", attente=45))
    s = service(faux)
    s._attendre = lambda d: (_ for _ in ()).throw(AssertionError("aucune attente attendue"))
    assert demander().status_code == 503 and faux.appels == 1


def test_fausse_citation_devient_reformulation():
    v = variante_valide(contexte="Le dossier affirme « la façade a toujours été la meilleure de son époque » selon la légende.")
    nettoyee = valider_variante(v, *_dossier(), "debutant", 8)
    assert "«" not in nettoyee.contexte and "la façade a toujours été" in nettoyee.contexte
    exacte = variante_valide(contexte="La promesse tient en une phrase : « Cette façade réduit la température de 8 °C dans toutes les classes. »")
    assert "«" in valider_variante(exacte, *_dossier(), "debutant", 8).contexte


def test_indices_limites_a_cinq():
    v = valider_variante(variante_valide(indices=[f"Indice numéro {i}, à examiner avec soin." for i in range(1, 8)]), *_dossier(), "debutant", 8)
    assert len(v.indices) == 5


def test_identifiants_masques_dans_les_journaux():
    from app.services.groq_service import _sans_identifiants
    assert "org_01" not in _sans_identifiants("Rate limit in organization `org_01abcdef123456` service tier")


def test_generations_simultanees_un_seul_appel():
    """Deux demandes simultanées (double clic, double rendu) : Groq n'est appelé qu'une fois."""
    import threading
    import time as temps

    class GroqLent(FauxGroq):
        def completer_json(self, messages, **options):
            temps.sleep(0.3)
            return super().completer_json(messages, **options)

    faux = GroqLent(variante_valide())
    service(faux)
    reponses = []
    fils = [threading.Thread(target=lambda: reponses.append(demander())) for _ in range(2)]
    for f in fils:
        f.start()
    for f in fils:
        f.join()
    assert [r.status_code for r in reponses] == [200, 200]
    assert faux.appels == 1
    assert sorted(r.json()["origine"] for r in reponses) == ["cache", "generation"]


def test_resultat_d_une_source_permis():
    """Décrire ce qu'une source a mesuré n'est pas attribuer un effet à l'invention."""
    v = variante_valide()
    v["fragments"][2]["formulation"] = "Dans une école belge, la ventilation nocturne a refroidi le bâtiment selon cette étude."
    valider_variante(v, *_dossier(), "debutant", 8)
