"""Migre data/fiches.json vers MongoDB Atlas (collection « fiches »).

Usage, depuis le dossier backend :

    .venv/Scripts/python scripts/migrer_fiches.py              # simulation : n'écrit rien
    .venv/Scripts/python scripts/migrer_fiches.py --appliquer  # écrit (upsert par id)
    .venv/Scripts/python scripts/migrer_fiches.py --appliquer --ecraser
        # remplace aussi les fiches déjà présentes dans MongoDB et différentes du JSON

Le script valide tout le fichier avant d'écrire, ne supprime jamais une fiche absente du
JSON, ne modifie jamais le JSON et peut être relancé sans créer de doublons.
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pydantic import ValidationError  # noqa: E402

from app.config import settings  # noqa: E402
from app.services import base_donnees  # noqa: E402
from app.services.migration import migrer  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Migration de fiches.json vers MongoDB.")
    parser.add_argument("--fichier", type=Path, default=settings.data_dir / "fiches.json")
    parser.add_argument("--appliquer", action="store_true", help="écrire dans MongoDB (sinon : simulation)")
    parser.add_argument("--ecraser", action="store_true", help="remplacer les fiches existantes différentes du JSON")
    args = parser.parse_args()

    simulation = not args.appliquer
    print(f"Fichier source : {args.fichier}")
    print(f"Base cible     : {settings.mongodb_database} (adresse masquée)")
    print(f"Mode           : {'SIMULATION — aucune écriture' if simulation else 'APPLICATION'}{' + écrasement autorisé' if args.ecraser else ''}\n")
    try:
        bilan = migrer(base_donnees.base(), args.fichier, simulation=simulation, ecraser=args.ecraser)
    except (ValidationError, ValueError) as e:
        print(f"Fichier invalide : rien n'a été écrit.\n{e}")
        return 2
    except Exception as e:  # connexion, authentification, réseau…
        print(f"Base MongoDB inaccessible ({type(e).__name__}) : rien n'a été écrit.")
        return 3
    finally:
        base_donnees.fermer()

    print(f"Fichier validé : {bilan.fiches} fiche(s), {bilan.affirmations} affirmation(s), {bilan.sources} source(s).")
    print(f"  à créer / créées        : {bilan.creees or '—'}")
    print(f"  à remplacer / remplacées: {bilan.remplacees or '—'}")
    print(f"  déjà identiques         : {bilan.identiques or '—'}")
    print(f"  conflits (non écrits)   : {bilan.conflits or '—'}")
    print(f"  dans MongoDB, absentes du JSON (conservées) : {bilan.hors_fichier or '—'}")
    if bilan.conflits:
        print("\nDes fiches existent déjà dans MongoDB avec un contenu différent : elles n'ont pas été modifiées.")
        print("Relancez avec --ecraser pour les remplacer par la version du JSON.")
    if not simulation:
        print(f"\nVérification après écriture : {len(bilan.verifiees)} fiche(s) identique(s) au JSON, écarts : {bilan.ecarts or 'aucun'}.")
        return 1 if bilan.ecarts else 0
    print("\nSimulation terminée. Relancez avec --appliquer pour écrire.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
