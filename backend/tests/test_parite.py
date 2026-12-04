"""Parité Python / navigateur (moteur 4) — le serveur fait foi, le navigateur n'en est qu'une copie.

Le moteur TypeScript (frontend/src/moteur) ne sert qu'à l'aperçu local quand le serveur ne répond
pas. Ce test vérifie, en exécutant réellement ce code TypeScript avec Node :
1. la configuration (methode.json) est identique octet pour octet des deux côtés ;
2. mêmes axes (et même plafond) → même score, même pourcentage, même catégorie, même fourchette ;
3. les deux moteurs de règles locales extraient la même chose des textes témoins ;
4. mêmes indices → même fiabilité (axes, observations, plafond 64 % de l'analyse sans source).
Ce qui n'est PAS comparé : la vérification par les sources (registre, articles), que seul le
serveur fait ; l'aperçu local n'a donc jamais les axes « references » et « preuves ».

Ignoré si Node est introuvable (PATH ou NODE_BIN).
"""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

from app.config.methode import METHODE
from app.schemas.analysis import Affirmation, AnalyseLlm, AnalyzeRequest, Axe, Degradation, Formulation, Incoherence
from app.services import fiabilite, regles
from app.services.analysis_service import MODELE_REGLES, construire_rapport

RACINE = Path(__file__).resolve().parents[2]
FRONT = RACINE / "frontend"
TEMOINS = json.loads((Path(__file__).parent / "data" / "textes_temoins.json").read_text(encoding="utf-8"))["textes"]
LOCAL = Degradation(service="regles", code="serveur_injoignable", message="aperçu local", transitoire=True)


def _axes(triplets: list[tuple[float, float, float]], cles=("source", "methode", "portee", "ton", "pression", "coherence",
                                                            "references", "preuves")) -> list[dict]:
    return [Axe(cle=cles[i], libelle=cles[i], question="", poids=p, alpha=a, beta=b, moyenne=a / (a + b), observations=[]).model_dump()
            for i, (a, b, p) in enumerate(triplets)]


FORMULES = [
    (_axes([(1, 1, 0.25), (1, 1, 0.2), (1, 1, 0.2), (1, 1, 0.15), (1, 1, 0.1), (1, 1, 0.1)]), None),
    (_axes([(2, 1, 0.25), (1, 2, 0.2), (3, 1, 0.2), (1, 6, 0.15), (1, 4, 0.1), (1, 1, 0.1)]), None),
    (_axes([(5, 1, 0.25), (4, 1, 0.2), (4, 1, 0.2), (1, 1, 0.15), (1, 1, 0.1), (1, 1, 0.1), (5, 1, 0.2), (6, 1, 0.6)]), 0.6),
    (_axes([(5, 1, 0.25), (4, 1, 0.2), (4, 1, 0.2), (1, 1, 0.15), (1, 1, 0.1), (1, 1, 0.1), (5, 1, 0.2), (6, 1, 0.6)]), 0.4),
    (_axes([(1, 3, 0.25), (1, 3, 0.2), (1, 1, 0.2)]), 0.64),  # sous le plafond : rien n'est coupé
    (_axes([(64.5, 35.5, 1)]), None),  # 64,5 % : arrondi demi vers le haut → 65 % « bien documenté »
]

# Réponse d'IA simulée qui exerce les règles du moteur 4 : passage de source partagé (compté une
# fois), opinion (hors axes), date (méthode et portée sans objet), sensationnalisme, incohérence.
TEXTE_IA = ("Selon le rapport 2041 de l’Agence régionale du climat, la façade a réduit la température de 3 °C dans les 12 "
            "classes exposées au sud. Selon le rapport 2041 de l’Agence régionale du climat, les mesures ont eu lieu en 2040. "
            "À mon avis, c’est la plus belle façade du pays. Un résultat spectaculaire !")
SOURCE = "Selon le rapport 2041 de l’Agence régionale du climat"
REPONSE_IA = {
    "resume": "Une façade a réduit la température.",
    "affirmations": [
        {"enonce": "La façade a réduit la température de 3 °C.", "type": "resultat",
         "extrait": "la façade a réduit la température de 3 °C dans les 12 classes exposées au sud",
         "source": {"present": True, "extrait": SOURCE}, "portee": {"present": True, "extrait": "dans les 12 classes exposées au sud"}},
        {"enonce": "Les mesures ont eu lieu en 2040.", "type": "date", "extrait": "les mesures ont eu lieu en 2040",
         "source": {"present": True, "extrait": SOURCE}},
        {"enonce": "C’est la plus belle façade du pays.", "type": "opinion", "extrait": "À mon avis, c’est la plus belle façade du pays"},
    ],
    "formulations": [{"extrait": "spectaculaire", "type": "sensationnalisme", "explication": "Emphase."}],
    "incoherences": [{"description": "Deux rapports de même nom.", "extraits": ["les mesures ont eu lieu en 2040"]}],
}


def _node() -> str | None:
    return os.getenv("NODE_BIN") or shutil.which("node")


def _rapport_regles(texte: str):
    demande = AnalyzeRequest(texte=texte)
    return construire_rapport(demande, regles.analyser(demande.texte), MODELE_REGLES, 0, mode="regles")


def _indices_ia() -> dict:
    r = construire_rapport(AnalyzeRequest(texte=TEXTE_IA), AnalyseLlm.model_validate(REPONSE_IA), "faux", 0)
    return {"texte": r.texte, "affirmations": [a.model_dump(mode="json") for a in r.affirmations],
            "formulations": [f.model_dump(mode="json") for f in r.formulations],
            "incoherences": [i.model_dump(mode="json") for i in r.incoherences], "mode": "ia"}


def _indices_regles(rapport_ts: dict) -> dict:
    return {"texte": rapport_ts["texte"], "affirmations": rapport_ts["affirmations"], "formulations": rapport_ts["formulations"],
            "incoherences": rapport_ts["incoherences"], "mode": "regles"}


def _fiabilite_python(x: dict) -> dict:
    f = fiabilite.evaluer(x["texte"], [Affirmation.model_validate(a) for a in x["affirmations"]],
                          [Formulation.model_validate(a) for a in x["formulations"]],
                          [Incoherence.model_validate(a) for a in x["incoherences"]], x["mode"], [LOCAL])
    return f.model_dump(mode="json")


COMPARES = ("version", "mode", "score", "pourcentage", "categorie", "categorie_libelle", "avertissement", "plafond", "incertitude", "axes")


def _commun(f: dict) -> dict:
    return {k: f.get(k) for k in COMPARES}


def _sans_none(x):
    """Les champs facultatifs absents côté TypeScript valent None côté Python."""
    if isinstance(x, dict):
        return {k: _sans_none(v) for k, v in x.items() if v is not None}
    if isinstance(x, list):
        return [_sans_none(v) for v in x]
    return x


# --------------------------------------------------------------------------- sans Node


def test_config_identique_des_deux_cotes():
    back = (RACINE / "backend" / "app" / "config" / "methode.json").read_bytes()
    front = (FRONT / "src" / "moteur" / "methode.json").read_bytes()
    assert back == front, "Recopiez backend/app/config/methode.json dans frontend/src/moteur/"


def test_poids_des_six_axes_somment_a_un():
    assert abs(sum(a["poids"] for a in METHODE["axes"]) - 1) < 1e-12


def test_arrondi_demi_vers_le_haut_comme_javascript():
    assert fiabilite.arrondi_pourcent(0.125) == 13  # round() de Python donnerait 12


def test_aucun_extrait_invente_dans_les_observations():
    for texte in TEMOINS:
        r = _rapport_regles(texte)
        for axe in r.fiabilite.axes:
            for o in axe.observations:
                if o.passage:
                    assert r.texte[o.passage.debut:o.passage.fin] == o.passage.texte


# --------------------------------------------------------------------------- avec Node : le vrai code TypeScript


@pytest.fixture(scope="module")
def base_du_module():
    """Base en mémoire pour la fixture de module ci-dessous : elle s'exécute AVANT la base de test
    de chaque fonction (conftest) et ne doit jamais ouvrir une connexion à la vraie base."""
    import mongomock

    from app.config import settings
    from app.services import base_donnees
    from app.services.migration import migrer
    from app.services.migration_domaines import migrer_domaines

    db = mongomock.MongoClient(tz_aware=True)["TimeVaultParite"]
    migrer(db, settings.data_dir / "fiches.json", simulation=False)
    migrer_domaines(db, simulation=False)
    base_donnees.utiliser(db)
    yield db
    base_donnees.utiliser(None)


@pytest.fixture(scope="module")
def navigateur(tmp_path_factory, base_du_module):
    node = _node()
    if not node:
        pytest.skip("Node introuvable (PATH ou NODE_BIN) : parité avec le navigateur non vérifiée.")
    dossier = tmp_path_factory.mktemp("parite")

    def lancer(entree: dict) -> dict:
        f = dossier / "entree.json"
        f.write_text(json.dumps(entree, ensure_ascii=False), encoding="utf-8")
        sortie = subprocess.run([node, "--experimental-strip-types", "--no-warnings", "scripts/parite.ts", str(f)],
                                cwd=FRONT, capture_output=True, timeout=120, check=False)
        assert sortie.returncode == 0, sortie.stderr.decode("utf-8", "replace")
        return json.loads(sortie.stdout.decode("utf-8"))

    premier = lancer({"textes": TEMOINS, "formules": [{"axes": a, "plafond": p} for a, p in FORMULES], "indices": []})
    # Deuxième passe : les indices extraits par le navigateur lui-même, plus ceux d'une réponse d'IA.
    indices = [_indices_ia()] + [_indices_regles(r) for r in premier["rapports"]]
    second = lancer({"textes": [], "formules": [], "indices": indices})
    return {**premier, "indices": indices, "fiabilites": second["fiabilites"]}


@pytest.mark.parametrize("i", range(len(FORMULES)))
def test_memes_axes_meme_score(navigateur, i):
    axes, plafond = FORMULES[i]
    py = fiabilite.combiner([Axe(**a) for a in axes], "ia", plafond).model_dump(mode="json")
    assert _sans_none(_commun(navigateur["formules"][i])) == _sans_none(_commun(py))


@pytest.mark.parametrize("i", range(len(TEMOINS)))
def test_regles_locales_meme_extraction(navigateur, i):
    py = _rapport_regles(TEMOINS[i]).model_dump(mode="json")
    ts = navigateur["rapports"][i]
    for cle in ("texte", "resume", "formulations", "incoherences", "entites", "a_verifier", "synthese"):
        assert ts[cle] == py[cle], f"Texte témoin {i + 1}, champ « {cle} »"
    assert [(a["enonce"], a["passage"], a["evaluation"]) for a in ts["affirmations"]] == \
           [(a["enonce"], a["passage"], a["evaluation"]) for a in py["affirmations"]], f"Texte témoin {i + 1}, affirmations"


def test_memes_indices_ia_meme_fiabilite(navigateur):
    x = navigateur["indices"][0]
    ts, py = navigateur["fiabilites"][0], _fiabilite_python(x)
    assert _sans_none(_commun(ts)) == _sans_none(_commun(py))
    # Les règles du moteur 4 ont bien été exercées : la source partagée compte une fois, l'opinion
    # n'entre dans aucun axe, la date n'est jugée ni sur la méthode ni sur la portée.
    source = next(a for a in py["axes"] if a["cle"] == "source")
    assert source["alpha"] == 2
    assert not any(o["passage"] and "mon avis" in o["passage"]["texte"] for a in py["axes"] for o in a["observations"])


@pytest.mark.parametrize("i", range(len(TEMOINS)))
def test_memes_indices_regles_meme_fiabilite(navigateur, i):
    x = navigateur["indices"][i + 1]
    assert _sans_none(_commun(navigateur["fiabilites"][i + 1])) == _sans_none(_commun(_fiabilite_python(x)))


def test_apercu_local_jamais_bien_documente(navigateur):
    for f in navigateur["fiabilites"]:
        assert f["score"] <= METHODE["verification"]["plafond_degradee"] and f["categorie"] != "bien_documente"
