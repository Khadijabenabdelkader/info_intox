"""Crée la collection « domaines » et rattache chaque fiche à son domaine (`domaine_id`).

Usage, depuis le dossier backend :

    .venv/Scripts/python scripts/migrer_domaines.py              # simulation : n'écrit rien
    .venv/Scripts/python scripts/migrer_domaines.py --appliquer  # écrit (ajouts uniquement)
    .venv/Scripts/python scripts/migrer_domaines.py --appliquer --sauvegarde chemin.json
        # enregistre d'abord une copie des fiches (id, domaine_id) avant écriture

Aucune donnée n'est supprimée ; un domaine ou un rattachement déjà différent n'est jamais
écrasé ; une fiche sans correspondance validée est signalée, pas rattachée au hasard.
"""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pydantic import ValidationError  # noqa: E402

from app.config import settings  # noqa: E402
from app.services import base_donnees  # noqa: E402
from app.services.migration_domaines import CORRESPONDANCE, migrer_domaines  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Migration des domaines du Musée.")
    parser.add_argument("--appliquer", action="store_true", help="écrire dans MongoDB (sinon : simulation)")
    parser.add_argument("--sauvegarde", type=Path, help="fichier où copier l'état des fiches avant écriture")
    args = parser.parse_args()
    simulation = not args.appliquer
    print(f"Base cible : {settings.mongodb_database} (adresse masquée)")
    print(f"Mode       : {'SIMULATION — aucune écriture' if simulation else 'APPLICATION'}\n")
    try:
        db = base_donnees.base()
        if args.sauvegarde and not simulation:
            etat = list(db[base_donnees.FICHES].find({}, {"_id": False, "id": True, "domaine_id": True}))
            args.sauvegarde.write_text(json.dumps(etat, ensure_ascii=False, indent=2), "utf-8")
            print(f"Sauvegarde de {len(etat)} fiche(s) : {args.sauvegarde}")
        bilan = migrer_domaines(db, simulation=simulation)
    except (ValidationError, ValueError) as e:
        print(f"domaines.json invalide : rien n'a été écrit.\n{e}")
        return 2
    except Exception as e:  # connexion, authentification, réseau…
        print(f"Base MongoDB inaccessible ({type(e).__name__}) : rien n'a été écrit.")
        return 3
    finally:
        base_donnees.fermer()

    print(f"Domaines à créer / créés      : {bilan.domaines_crees or '—'}")
    print(f"Domaines déjà identiques       : {bilan.domaines_identiques or '—'}")
    print(f"Domaines en conflit (intacts)  : {bilan.domaines_conflits or '—'}")
    print("Fiches à rattacher / rattachées :")
    for fid in bilan.fiches_associees:
        domaine, raison = CORRESPONDANCE[fid]
        print(f"  {fid:<22} → {domaine:<14} ({raison})")
    print(f"Fiches déjà rattachées         : {bilan.fiches_deja_associees or '—'}")
    print(f"Fiches en conflit (intactes)   : {bilan.fiches_conflits or '—'}")
    print(f"Fiches SANS correspondance     : {bilan.fiches_sans_correspondance or '—'}")
    if bilan.fiches_sans_correspondance:
        print("  → à valider par l'équipe : ajoutez-les à CORRESPONDANCE (app/services/migration_domaines.py).")
    if not simulation:
        print(f"\nVérification après écriture : fiches sans domaine valide → {bilan.fiches_sans_domaine_valide or 'aucune'}.")
        return 1 if bilan.fiches_sans_domaine_valide else 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
