# VériFutur 2046 — Le musée des réussites de l'Humanité
 
> Projet réalisé par l'équipe **X_men** pendant la **Nuit de l'Info 2026**.
> Sujet national : le musée des réussites de l'Humanité (2006–2046).
> Défi : **« Info ou intox ? Les maths et l'IA à l'épreuve »**, proposé par l'École supérieure des sciences et de la technologie de Hammam Sousse.
 
## Liens pour le jury
 
| | Lien |
|---|---|
| **Site déployé (prototype à tester)** | **[https://votre-site.vercel.app]([https://votre-site.vercel.app](https://info-intox.vercel.app/))** |
| **Présentation** (fonctionnalités, méthode, limites) | **[lien vers la présentation]([https://lien-de-la-presentation](https://www.canva.com/design/DAHcsat7oOU/RwCovs8Y_F8-98lrXtZjzA/edit))** |
| **Démonstration** (vidéo des trois exemples) | **[ lien vers la vidéo]([https://lien-de-la-demo](https://drive.google.com/file/d/1coVVwwRIISUNSm_fQ035yunl8lsw81Xc/view?usp=sharing))** |
| API (documentation interactive) | [https://votre-api.onrender.com/docs]([https://votre-api.onrender.com/docs](https://info-intox.onrender.com/)) |
 
 
---
 
## L'idée
 
Nous sommes en 2046. Un musée expose les réussites extraordinaires de l'Humanité. Chaque pièce exposée est une **promesse** qui doit **montrer ses preuves** avant d'être crue.
 
Les visiteurs peuvent aussi **créer de nouveaux musées**, chacun consacré à un domaine précis (santé, énergie, architecture…). Mais rien n'y entre sans contrôle : tout texte doit d'abord **passer par l'Analyseur de vérité** avant d'être publié dans le musée de son domaine.
 
VériFutur 2046 aide le visiteur à estimer la fiabilité d'une information : il colle un texte, le module repère des indices, calcule un score avec une méthode fixe et explicable, explique son résultat et montre ce qui reste incertain.
 
Notre principe central : **le score mesure la documentation d'un texte, pas sa vérité.** Un texte bien sourcé peut citer une source erronée ; un texte sans source peut dire vrai. Le module dit ce que le texte permet de vérifier, et ce qu'il faudrait encore vérifier.
## Fonctionnalités
 
| Espace | Ce que fait le visiteur |
|---|---|
| **Le Cœur de l'Humanité** (accueil) | Hall en 3D, présentation du musée, des collections et du laboratoire. |
| **Le Musée** | Parcourt les inventions, ouvre leur salle, lit leur promesse, « l'invention en 2046 », « ce qui existe déjà » et leur dossier de sources réelles. |
| **L'Analyseur de vérité** | Colle un texte et obtient un rapport : affirmations repérées, passages exacts, critères, score de fiabilité, ce qui reste à vérifier. |
| **La Carte des preuves** | Voit, pour chaque affirmation du musée, ce que chaque source démontre vraiment, ce qu'elle ne démontre pas, et le niveau de preuve qui en résulte. |
| **Les Archives** | Retrouve les dossiers de preuves et les enquêtes archivées. |
| **Le Conservateur** | Bouton présent sur tout le site pour une analyse rapide d'un texte sans AI. |
| **Le Défi : l'Architecte de la vérité** | Joue à classer des sources réelles (soutient, insuffisant, contredit), puis découvre le verdict et ses erreurs expliquées. |

 
## Structure du dépôt
 
```
time-vault-2046/
├─ render.yaml                 Déploiement de l'API sur Render
├─ docs/                       Procédures (ajouter une source…)
├─ backend/
│  ├─ main.py                  Point d'entrée
│  ├─ app/
│  │  ├─ config/               Variables d'environnement, methode.json (formule)
│  │  ├─ routes/               analyse, archives, collection, défis, preuves
│  │  ├─ services/             IA, vérification des extraits, calculs, règles, base de données
│  │  └─ schemas/              Modèles Pydantic
│  ├─ data/fiches.json         Catalogue du musée
│  ├─ scripts/                 Migration du catalogue vers MongoDB
│  └─ tests/                   Tests pytest
└─ frontend/
   ├─ vercel.json              Réécriture des adresses vers index.html
   └─ src/
      ├─ pages/                Accueil, Musée, Salle, Analyseur, Défi, Archives
      ├─ components/           Scène 3D, rapport d'enquête, carte des preuves, défi…
      ├─ services/             Appels à l'API
      └─ types/                Types TypeScript
```
 
## Lancer le projet en local
 
**Prérequis :** Python 3.12 et une clé Groq gratuite .
 
### API
 
```bash
cd backend
python -m venv .venv
# Windows : .venv\Scripts\activate    —    macOS / Linux : source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          
python -m uvicorn main:app --reload
```
 
 
### Site
 
```bash
cd frontend
npm install
cp .env.example .env.local   
npm run dev
```
 
 
### Variables d'environnement
 
| Variable | Où | Rôle |
|---|---|---|
| `GROQ_API_KEY` | backend | Clé de l'API Groq  |
| `GROQ_MODEL` | backend | Modèle de l'Analyseur |
| `MONGODB_URI` | backend | Adresse de la base MongoDB Atlas |
| `ORIGINES_AUTORISEES` | backend | Adresses du site autorisées à appeler l'API (CORS) |
| `VITE_API_URL` | frontend | Adresse publique de l'API, sans `/` final |
 
Les fichiers `.env` ne sont jamais versionnés.
 
### Tests
 
```bash
cd backend
python -m pytest
```
 
## Déploiement
 
- **API sur Render** : le fichier `render.yaml` décrit le service . Les secrets sont saisis dans le tableau de bord Render.
- **Site sur Vercel** : dossier racine `frontend`, commande `npm run build`, variable `VITE_API_URL` pointant vers l'API Render.
- **MongoDB Atlas** : l'accès réseau doit autoriser le serveur Render.
 
## L'équipe
 
Équipe **X_men**, Nuit de l'Info 2026.
 
