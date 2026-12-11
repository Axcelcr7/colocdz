# Rapport de Sprint 1 (Semaines 1–2) — ColocDZ

## Objectifs du Sprint 1
- Initialiser le dépôt GitHub, les conventions de code et l'architecture en couches (Routes → Services → Repositories → Base de données).
- Concevoir les 6 diagrammes UML ciblés et le Journal des Décisions d'Architecture (`docs/ADR.md`).
- Implémenter l'authentification sécurisée (JWT + bcrypt), le CRUD des groupes/membres, et le cœur algorithmique d'arithmétique exacte en centimes.

## Répartition & Tâches Accomplies
- **Membre 1 (Architecture & Sécurité)** : Schéma SQLite normalisé, migrations (`migrations.ts`), authentification JWT (`authService.ts`), middleware RBAC et isolation des groupes.
- **Membre 2 (Algorithmique Métier)** : Service `money.ts` (calculs en centimes entiers, méthode Hamilton des pourcentages) et tests unitaires (`tests/unit/money.test.ts`).
- **Membre 3 (Frontend & Modélisation)** : Modélisation UML (`docs/UML.md`), mise en place React + Vite + Tailwind CSS, écran de connexion avec comptes de démonstration.

## Obstacles Rencontrés
- Risque d'erreur d'arrondi lors du partage d'une facture de `10 000.00 DZD` entre 3 colocataires (`3333.33 * 3 = 9999.99`).
- Gestion des requêtes imbriquées lors du chargement de dizaines de dépenses et de leurs parts respectives.

## Changement de Cap et Leçons Apprises
- **Changement de Cap** : Abandon complet des types flottants (`number` décimal) au profit du stockage exclusif en centimes entiers et du calcul `BigInt` pour les conversions.
- **Leçon Apprise** : L'écriture des tests unitaires sur `splitEqualExact` dès la semaine 1 a permis de valider immédiatement la distribution déterministe du reste sans aucune dérive comptable.
