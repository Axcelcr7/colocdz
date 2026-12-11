# Guide de Déploiement (100 % Gratuit) — ColocDZ

Ce guide décrit le déploiement complet de **ColocDZ** sur des plateformes gratuites sans carte bancaire.

---

## 1. Variables d'Environnement Requises

Consultez `.env.example` à la racine du dépôt. Ne commitez jamais de fichier `.env`.

| Variable | Description | Exemple |
| :--- | :--- | :--- |
| `PORT` | Port d'écoute du serveur Express | `3000` |
| `DATABASE_PATH` | Chemin vers la base SQLite (ou URL PostgreSQL si migration Neon) | `./data/colocdz.db` |
| `FRANKFURTER_API_URL` | Endpoint de l'API gratuite Frankfurter v2 | `https://api.frankfurter.dev/v2` |
| `ALLOWED_ORIGINS` | Origines CORS autorisées en production | `https://colocdz.vercel.app` |
| `APP_URL` | URL publique de l'application déployée | `https://colocdz.vercel.app` |
| `JWT_SECRET` | Clé secrète HS256 (min. 32 caractères, injectée dans les secrets plateforme) | *(générée aléatoirement)* |

---

## 2. Déploiement Full-Stack sur Render (Web Service Gratuit)

1. Créez un compte gratuit sur **Render** et liez votre dépôt GitHub.
2. Créez un nouveau **Web Service** pointant sur la branche `main`.
3. Configurez les commandes suivantes :
   - **Build Command** : `npm install && npm run build`
   - **Start Command** : `NODE_ENV=production npm start`
4. Ajoutez les variables d'environnement dans l'onglet **Environment** (`JWT_SECRET`, `ALLOWED_ORIGINS`, `FRANKFURTER_API_URL`).
5. Configurez le **Health Check Path** sur `/health`.

---

## 3. Déploiement Frontend Séparé (Vercel / Cloudflare Pages) — Optionnel

Si vous déployez uniquement l'interface statique sur **Vercel** ou **Cloudflare Pages** :
1. **Build Command** : `npm run build`
2. **Output Directory** : `dist`
3. Configurez les réécritures `/api/*`, `/docs` et `/health` vers l'URL de votre backend Render, et ajoutez l'URL Vercel dans `ALLOWED_ORIGINS` côté backend.

---

## 4. Vérification Post-Déploiement

1. Ouvrez `https://<votre-url>/health` → doit retourner `{"status":"ok","service":"colocdz-api"}`.
2. Ouvrez `https://<votre-url>/docs` → affiche la documentation interactive OpenAPI 3.0.
3. Connectez-vous avec le compte de démonstration `amine@colocdz.dz` / `ColocDZ2026!`.
