"""Chargement de la configuration unique du moteur (methode.json).

Critères, axes, poids, seuils et listes de règles : une seule source. Le serveur fait foi :
chaque analyse passe par lui et est archivée dans MongoDB (collection « analyses »).
frontend/src/moteur/methode.json en est une copie identique (vérifiée par tests/test_parite.py),
utilisée seulement pour l'aperçu local quand le serveur ne répond pas.
"""

import json
from pathlib import Path
from typing import Any

FICHIER = Path(__file__).with_name("methode.json")

METHODE: dict[str, Any] = json.loads(FICHIER.read_text(encoding="utf-8"))
REGLES: dict[str, Any] = METHODE["regles"]
TEXTES: dict[str, str] = METHODE["textes"]
