# Journal des Décisions d'Architecture (ADR) — ColocDZ

## ADR-01 : Modélisation des Montants en Centimes Entiers & Simplification des Dettes

### Contexte
Les calculs financiers sur des montants en dinars algériens (`DZD`) et en devises étrangères (`EUR`, `USD`) subissent des dérives d'arrondi lorsqu'ils utilisent des nombres flottants IEEE-754 (`0.1 + 0.2 = 0.30000000000000004`). De plus, dans un groupe de colocataires, les dettes directes créent des chaînes transitives redondantes (`A -> B -> C`).

### Alternatives Envisagées
1. **Stockage en `FLOAT` / `REAL`** : Rejeté en raison des pertes de centimes sur les divisions par 3 (`10 000 / 3`).
2. **Stockage en `INTEGER` (centimes)** couplé à `BigInt` pour les conversions et à la méthode de Hamilton (plus grand reste) pour les pourcentages.
3. **Simplification par programmation linéaire complète (NP-difficile)** vs **Appariement exact par paires + Glouton max-débiteur/max-créditeur**.

### Décision Retenue
- Tous les montants en base (`amount_dzd_centimes`, `share_dzd_centimes`, `original_amount_centimes`) sont stockés en **entiers représentant des centimes** (`1 DZD = 100 centimes`).
- Les taux de change sont stockés en millionièmes (`rate_micros = Math.round(rate * 1_000_000)`) et convertis via `BigInt` avec arrondi exact au centime le plus proche.
- L'algorithme de simplification (`src/server/services/debtSimplifier.ts`) exécute d'abord un appariement exact (`debtor.amount === creditor.amount`) puis un appariement glouton trié, garantissant un maximum de `N - 1` virements tout en vérifiant l'invariant `SUM(netBalance) === 0`.

---

## ADR-02 : Intégration Frankfurter API v2, Stratégie de Cache & Performance SQL

### Contexte
Chaque saisie de dépense en `EUR` ou `USD` nécessite le taux du jour vers le `DZD`. Appeler une API externe à chaque requête utilisateur exposerait l'application à des latences élevées et à des pannes réseau.

### Alternatives Envisagées
1. **Appel synchrone sans cache** : Lent et fragile si l'API externe est indisponible.
2. **Tâche Cron externe payante** : Interdite par la contrainte 100 % gratuite.
3. **Cache persistant en base (`exchange_rate_cache`) avec TTL 6 heures + Timeout 4 secondes + Fallback** : Solution retenue.

### Décision Retenue
- `ExchangeRateService` (`src/server/services/exchangeRateService.ts`) interroge d'abord la table indexée `exchange_rate_cache`.
- Si l'entrée est fraîche (`expires_at > now`), elle est retournée immédiatement (`FRANKFURTER_CACHE`).
- Sinon, un appel `GET https://api.frankfurter.dev/v2/rate/{BASE}/DZD` est lancé avec `AbortController` limité à **4000 ms**. En cas de timeout ou d'erreur réseau, le système bascule sur le cache expiré ou sur les taux de référence documentés (`FALLBACK_CACHE`) sans jamais bloquer la saisie de dépense.
- Côté base de données, les requêtes de liste d'un groupe chargent toutes les dépenses et toutes leurs parts en **2 requêtes SQL indexées** (`idx_expenses_group_date`, `idx_expense_shares_expense_id`), éliminant totalement le problème **N+1**.

---

## ADR-03 : Sécurité JWT, Contrôle d'Accès RBAC/Ownership & Contraintes d'Hébergement Gratuit

### Contexte
Les données financières d'une colocation sont privées : un utilisateur B ne doit jamais pouvoir lire les dépenses ou confirmer un règlement d'un groupe auquel il n'appartient pas. Par ailleurs, les hébergeurs gratuits (Render) mettent le serveur en veille après 15 minutes d'inactivité.

### Décision Retenue
- **Hachage & JWT** : Les mots de passe sont hachés avec `bcryptjs` (coût 10). Les sessions utilisent des tokens JWT HS256 expirant au bout de `24h`, conservés exclusivement en mémoire côté client (jamais dans `localStorage`) et transmis via `Authorization: Bearer`.
- **RBAC & Machine à états** : Chaque route `/api/groups/:groupId/*` vérifie l'appartenance au groupe (`403 Forbidden` sinon). La confirmation d'un règlement (`PROPOSE -> CONFIRME`) est réservée au bénéficiaire (`toUserId`) ou au propriétaire du groupe (`OWNER`) ; toute transition depuis un état terminal renvoie `409 Conflict`.
- **Cold Start & CORS** : Exposition de `GET /health` surveillé au démarrage par le frontend (affichage d'un bandeau d'attente au-delà de `1.2s`), et liste blanche CORS stricte via `ALLOWED_ORIGINS` / `APP_URL`.
