"""Chargement de la configuration unique du moteur (methode.json).

Critères, axes, poids, seuils et listes de règles : une seule source, lue par le serveur.
Le navigateur n'a pas de copie du moteur : chaque analyse passe par le serveur, qui
l'archive dans MongoDB (collection « analyses »).
"""

import json
from pathlib import Path
from typing import Any

FICHIER = Path(__file__).with_name("methode.json")

METHODE: dict[str, Any] = json.loads(FICHIER.read_text(encoding="utf-8"))
REGLES: dict[str, Any] = METHODE["regles"]
TEXTES: dict[str, str] = METHODE["textes"]
