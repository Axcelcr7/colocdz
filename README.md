# ColocDZ — Gestionnaire de Dépenses Partagées & Simplification de Dettes

![CI Status](https://img.shields.io/github/actions/workflow/status/team-colocdz/colocdz/ci.yml?branch=main&label=CI%20Pipeline)

**ColocDZ** est une plateforme web complète destinée aux colocataires et groupes d'étudiants algériens pour suivre leurs dépenses communes, convertir automatiquement les paiements en devises étrangères (`EUR`, `USD`, `GBP`…) vers le Dinar Algérien (`DZD`), et calculer un plan de remboursement optimal minimisant le nombre de virements.

---

## Équipe & Liens Utiles

- **Équipe (3 étudiants)** : Membre 1 (Backend & Sécurité) · Membre 2 (Algorithmique & Tests) · Membre 3 (Frontend & UML)
- **Documentation API Interactive** : `/docs` (OpenAPI 3.0 / Swagger UI) et `/api/openapi.json`
- **Health Check (Cold Start)** : `/health`
- **Documentation Technique** :
  - [Modélisation UML (6 diagrammes)](docs/UML.md)
  - [Journal des Décisions d'Architecture (ADR)](docs/ADR.md)
  - [Guide de Déploiement Gratuit](docs/DEPLOYMENT.md)
  - [Rapports de Sprint (Sprint 1 & Sprint 2)](docs/SPRINT_1.md)

---

## Comptes de Démonstration Pré-remplis

Dès le premier lancement, la base est peuplée avec deux groupes réalistes (*Coloc Bab Ezzouar F3* et *Week-end Béjaïa & Cap Carbon*) et les comptes suivants (ou via les boutons d'accès rapide sur la page de connexion) :

| Nom | Email | Mot de passe | Rôle dans la démo |
| :--- | :--- | :--- | :--- |
| **Amine Benali** | `amine@colocdz.dz` | `ColocDZ2026!` | Propriétaire de *Coloc Bab Ezzouar F3* |
| **Sara Mansouri** | `sara@colocdz.dz` | `ColocDZ2026!` | Membre colocataire (dépense `10 000 DA / 3`) |
| **Karim Boudiaf** | `karim@colocdz.dz` | `ColocDZ2026!` | Membre colocataire (dépense en `EUR` + règlement `PROPOSE`) |
| **Yasmine Khelifi** | `yasmine@colocdz.dz` | `ColocDZ2026!` | Propriétaire de *Week-end Béjaïa & Cap Carbon* |
| **Mehdi Ziani** | `mehdi@colocdz.dz` | `ColocDZ2026!` | Membre voyage Béjaïa |

---

## Fonctionnalités Clés & Contraintes Métier

1. **Algorithme de Simplification des Dettes (`src/server/services/debtSimplifier.ts`)** :
   - Élimine les dettes transitives (`A -> B : 500 DA` et `B -> C : 500 DA` devient `A -> C : 500 DA`) et les cycles circulaires.
   - Affiche la comparaison **Avant simplification** vs **Plan simplifié** et vérifie l'invariant comptable `SUM(netBalances) === 0`.
2. **Arithmétique Exacte en Centimes (`src/server/services/money.ts`)** :
   - Zéro flottant : tous les montants sont manipulés en centimes entiers (`1 DZD = 100 centimes`).
   - Les parts égales (`splitEqualExact`), exactes (`validateExactSplits`) et par pourcentages (`splitByPercentagesExact` via la méthode de Hamilton) garantissent que la somme des parts égale toujours exactement le montant payé.
3. **Intégration Frankfurter API v2 + Cache SQL (`src/server/services/exchangeRateService.ts`)** :
   - Conversion au taux du jour (`https://api.frankfurter.dev/v2/rate/{BASE}/DZD`), mise en cache 6 heures dans `exchange_rate_cache`, timeout strict `4000ms` et fallback automatique en cas d'indisponibilité.
4. **Machine à États Stricte des Règlements (`src/server/services/settlementStateMachine.ts`)** :
   - `PROPOSE -> CONFIRME` (uniquement par le bénéficiaire ou le créateur du groupe) ou `PROPOSE -> ANNULE`.
   - Toute transition illégale depuis `CONFIRME` ou `ANNULE` est bloquée (`HTTP 409 Conflict`).
5. **Sécurité & Qualité** :
   - JWT HS256 (expiration 24h), hachage `bcryptjs`, validation stricte `zod`, requêtes SQL 100 % paramétrées, chargement groupé sans requêtes N+1, et interface bilingue Français / Arabe (RTL).

---

## Installation et Lancement en Local

```bash
# 1. Installer les dépendances
npm install

# 2. Configurer l'environnement (optionnel en local, des valeurs par défaut sûres sont utilisées)
cp .env.example .env

# 3. Lancer l'application complète (Express API + Vite Frontend sur http://localhost:3000)
npm run dev

# 4. Exécuter les tests unitaires et d'intégration
npm test

# 5. Vérifier le typage TypeScript et construire le bundle de production
npm run lint
npm run build
```
