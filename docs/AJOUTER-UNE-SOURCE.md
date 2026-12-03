# Ajouter une source à une fiche

Le catalogue du musée vit dans **MongoDB Atlas** (base `VeriFutur`, collection `fiches`) : chaque
fiche porte ses `affirmations` et ses `sources`. L’application lit uniquement MongoDB.

**`backend/data/fiches.json`** est le fichier de travail de l’équipe : on y ajoute les sources,
puis le script de migration les valide et les envoie dans MongoDB (§ 4, étape 7). Modifier le
fichier seul ne change rien sur le site tant que la migration n’a pas été relancée.

> **Règle absolue : aucune source inventée.** On n’ajoute une source qu’après avoir ouvert la
> page soi-même. Chaque extrait est copié **mot pour mot** depuis cette page. Un résumé, une
> traduction ou un souvenir ne sont pas des extraits.

---

## 1. Où écrire

```text
backend/data/fiches.json
└── [ fiche ]
    ├── id, titre, annee, promesse
    ├── affirmations : [ { id, texte, preuve_attendue } ]
    └── sources      : [ { …, affirmation_id → l’id d’une affirmation de CETTE fiche } ]
```

Une source se rattache à **une** affirmation précise de sa fiche, par `affirmation_id`.

---

## 2. Modèle commenté

Le modèle ci-dessous reprend une source **réelle** du fichier (étude de Breesch et al., 2018).
Les commentaires `//` servent à l’explication : **le JSON n’accepte pas de commentaires**,
il faut les retirer avant de coller.

```jsonc
{
  // Identifiant unique dans TOUTE la collection (minuscules, tirets). Un doublon bloque le démarrage.
  "id": "breesch-2018-ventilative-cooling-school",

  // L'id d'une affirmation de la même fiche (champ "affirmations"). Inconnu → refus au démarrage.
  "affirmation_id": "facade-respirante-8c",

  // Ce que la source fait vis-à-vis de l'affirmation (voir § 3).
  "type": "insufficient",

  // Titre exact du document, tel qu'il apparaît sur la page.
  "titre": "Ventilative Cooling in a School Building: Evaluation of the Measured Performances",

  // Auteurs et/ou éditeur, revue, DOI si disponible.
  "editeur": "Hilde Breesch, Bart Merema, Alexis Versele — Fluids 3(4), 68, MDPI (doi:10.3390/fluids3040068)",

  // URL réelle, consultable, en http(s). Vérifiez qu'elle s'ouvre.
  "url": "https://www.mdpi.com/2311-5521/3/4/68",

  // Date de publication AFFICHÉE sur la page (AAAA-MM-JJ, ou AAAA-MM, ou AAAA). null si absente.
  "date_publication": "2018-09-23",

  // Langue des extraits (code ISO) : ils restent dans leur langue d'origine, jamais traduits.
  "langue": "en",

  // Extraits copiés MOT POUR MOT (ponctuation comprise). Au moins un, jamais vide.
  "extraits": [
    "The building is cooled by natural night ventilation and indirect evaporative cooling (IEC).",
    "The results show that good thermal summer comfort was measured except during heat waves and/or periods with high occupancy."
  ],

  // Note du musée (pas une citation) : ce que la source établit réellement.
  "etablit": "De vraies mesures, dans un bâtiment d'enseignement belge refroidi notamment par ventilation nocturne : le confort d'été y est jugé bon, sauf pendant les canicules ou en forte occupation.",

  // Note du musée : ce qu'elle n'établit PAS, au regard de l'affirmation.
  "n_etablit_pas": "Ce n'est pas cette façade, et l'étude ne compare pas des classes avec et sans façade : elle ne mesure aucune baisse de 8 °C. Elle rappelle même une limite (canicules, forte occupation).",

  // true seulement si la source mesure DIRECTEMENT le résultat annoncé (voir § 3).
  "directe": false,

  // Pour une source directe : passage de la source qui décrit la méthode (doit figurer dans "extraits"). Sinon null.
  "methode": null,

  // Pour une source directe : passage qui délimite la portée (où, quand, combien de cas ; doit figurer dans "extraits"). Sinon null.
  "portee": null,

  // Date à laquelle VOUS avez ouvert et vérifié la page (AAAA-MM-JJ).
  "consulte_le": "2026-12-02"
}
```

---

## 3. Valeurs autorisées

| Champ | Obligatoire | Valeurs autorisées |
|---|---|---|
| `id` | oui | texte unique dans toute la collection |
| `affirmation_id` | oui | l’`id` d’une affirmation de la même fiche |
| `type` | oui | `support`, `contradiction`, `context`, `insufficient` (voir ci-dessous) |
| `titre` | oui | texte, 3 caractères minimum |
| `editeur` | oui | texte |
| `url` | oui | URL `http://` ou `https://` valide |
| `date_publication` | non | `"AAAA-MM-JJ"`, `"AAAA-MM"`, `"AAAA"` ou `null` |
| `langue` | non | code ISO (`fr`, `en`, `de`, `es`…) ; `fr` par défaut |
| `extraits` | oui | liste d’au moins un texte non vide, copié mot pour mot |
| `etablit` | oui | texte (note du musée) |
| `n_etablit_pas` | oui | texte (note du musée) |
| `directe` | non | `true` ou `false` ; `false` par défaut |
| `methode` | non | `null`, ou un passage présent mot pour mot dans `extraits` |
| `portee` | non | `null`, ou un passage présent mot pour mot dans `extraits` |
| `consulte_le` | conseillé | `"AAAA-MM-JJ"` |

### Choisir le `type`

| Type | Sens | `directe` | `methode` / `portee` | Compte dans le score ? |
|---|---|---|---|---|
| `support` | Mesure directe du résultat, qui va dans son sens | **`true` obligatoire** | autorisés | oui |
| `contradiction` | Mesure directe du résultat, qui le dément | **`true` obligatoire** | autorisés | oui |
| `context` | Explique un principe, sans mesurer ce résultat | `false` | **interdits** | non |
| `insufficient` | Touche le sujet (autre bâtiment, autre chiffre…) sans établir ce résultat | `false` | **interdits** | non |

**Une source qui explique un principe scientifique n’est pas une preuve d’un résultat chiffré.**
Exemple : une page sur la ventilation nocturne est du `context` ; seules des mesures comparatives
dans des classes comparables, avec et sans la façade, seraient un `support` (ou une
`contradiction`). Tant qu’aucune source directe n’existe, l’affirmation reste
**« Promesse non vérifiée »**.

### Garde-fous vérifiés au démarrage

Le backend refuse de démarrer (erreur de validation explicite) si :

- une source `support` ou `contradiction` n’est pas `directe` ;
- une source `context` ou `insufficient` est `directe` ou renseigne `methode` / `portee` ;
- `methode` ou `portee` n’est pas cité mot pour mot dans `extraits` ;
- un extrait est vide, ou l’URL est invalide ;
- `affirmation_id` ne désigne aucune affirmation de la fiche ;
- un `id` de fiche, d’affirmation ou de source apparaît deux fois.

---

## 4. Procédure

1. **Trouver** un document pertinent pour une affirmation précise d’une fiche.
2. **Ouvrir la page** dans un navigateur et vérifier qu’elle se charge (pas de 404, pas de
   paywall qui cache le passage cité).
3. **Copier l’extrait mot pour mot**, par copier-coller depuis la page — sans retoucher la
   ponctuation, sans traduire. Préférez une phrase entière.
4. **Relever** le titre exact, les auteurs ou l’éditeur, et la date de publication si elle est
   affichée (sinon `null`). Notez la date du jour dans `consulte_le`.
5. **Classer** la source (§ 3), puis rédiger `etablit` et `n_etablit_pas` : ce sont des notes du
   musée, honnêtes et précises sur ce que la source ne prouve pas.
6. **Ajouter** l’objet dans `sources` de la bonne fiche, avec le bon `affirmation_id`.
   Si l’affirmation n’existe pas encore, ajoutez-la dans `affirmations` (`id`, `texte`,
   et `preuve_attendue` : ce qu’il faudrait mesurer pour la prouver).
7. **Envoyer la fiche dans MongoDB** avec le script de migration : d’abord en simulation, qui
   valide tout le fichier sans rien écrire, puis pour de vrai :

   ```bash
   cd backend
   .venv\Scripts\python scripts\migrer_fiches.py              # simulation
   .venv\Scripts\python scripts\migrer_fiches.py --appliquer  # écriture (upsert par id)
   ```

   Si une règle est violée, rien n’est écrit et le message nomme la source fautive. Une fiche
   déjà présente dans MongoDB et différente du fichier est signalée comme « conflit » et n’est
   pas modifiée : relancez avec `--appliquer --ecraser` pour la remplacer par la version du
   fichier. Aucune fiche n’est jamais supprimée par le script. Le site sert la nouvelle version
   aussitôt, sans redémarrage.
8. **Lancer les tests** :

   ```bash
   cd backend
   .venv\Scripts\python -m pytest
   ```

9. **Vérifier dans le navigateur** : `http://localhost:5173/preuves/<id-de-la-fiche>` — la source
   apparaît dans la bonne zone du spectre, son lien ouvre le document original, et le niveau
   de preuve reflète uniquement les sources directes.
