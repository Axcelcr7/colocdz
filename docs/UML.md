# Modélisation UML Ciblée — ColocDZ

Les 6 diagrammes ci-dessous modélisent exclusivement le cœur métier réel de **ColocDZ** et correspondent strictement aux modèles (`src/server/models/types.ts`), services (`src/server/services/*`) et routes (`src/server/routes/api.ts`).

---

## 1. Diagramme de Cas d'Utilisation (Use Case)

```mermaid
flowchart LR
  Membre(["Membre / Colocataire"])
  Createur(["Créateur de Groupe (OWNER)"])
  Frankfurter(["API Frankfurter v2"])

  Createur --> Membre

  subgraph ColocDZ ["Périmètre MVP ColocDZ"]
    UC1("Créer un groupe de dépenses")
    UC2("Ajouter / Retirer un membre")
    UC3("Saisir une dépense partagée\n(Parts égales, exactes ou %)")
    UC4("Convertir une devise (EUR/USD -> DZD)")
    UC5("Consulter le tableau d'équilibre\net le plan simplifié des dettes")
    UC6("Proposer un règlement\n(BaridiMob / CCP / Espèces)")
    UC7("Confirmer ou annuler un règlement")
    UC8("Exporter le grand livre CSV")
  end

  Createur --> UC1
  Createur --> UC2
  Membre --> UC2
  Membre --> UC3
  Membre --> UC5
  Membre --> UC6
  Membre --> UC7
  Membre --> UC8

  UC3 -. "<<include>>" .-> UC4
  UC4 --> Frankfurter
```

---

## 2. Diagramme de Classes (Conception & Modèle de Données)

```mermaid
classDiagram
  class User {
    +int id
    +string fullName
    +string email
    +string passwordHash
    +UserRole role
    +string createdAt
  }

  class Group {
    +int id
    +string name
    +string description
    +GroupCategory category
    +string baseCurrency = "DZD"
    +int createdBy
    +string createdAt
  }

  class GroupMember {
    +int id
    +int groupId
    +int userId
    +GroupMemberRole role
    +string joinedAt
  }

  class Expense {
    +int id
    +int groupId
    +int paidByUserId
    +int createdByUserId
    +string description
    +ExpenseCategory category
    +string originalCurrency
    +int originalAmountCentimes
    +int exchangeRateMicros
    +RateSource rateSource
    +string rateDate
    +int amountDzdCentimes
    +SplitMode splitMode
    +string expenseDate
    +string createdAt
  }

  class ExpenseShare {
    +int id
    +int expenseId
    +int userId
    +int shareDzdCentimes
    +int? percentageBps
  }

  class Settlement {
    +int id
    +int groupId
    +int fromUserId
    +int toUserId
    +int amountDzdCentimes
    +SettlementStatus status
    +PaymentMethod method
    +string note
    +int proposedByUserId
    +int? confirmedByUserId
    +string createdAt
    +string updatedAt
    +assertTransition(targetStatus, actorUserId, isOwner)
  }

  class ExchangeRateCache {
    +int id
    +string baseCurrency
    +string targetCurrency = "DZD"
    +int rateMicros
    +string rateDate
    +string source
    +string fetchedAt
    +string expiresAt
  }

  class DebtSimplifierService {
    +computeDebtSimplification(members, expenses, settlements) DebtSimplificationSummary
    +simplifyDebtsFromBalances(entries) DebtTransfer[]
  }

  User "1" --> "0..*" GroupMember : participe
  Group "1" *-- "1..*" GroupMember : contient
  Group "1" *-- "0..*" Expense : regroupe
  Group "1" *-- "0..*" Settlement : enregistre
  Expense "1" *-- "1..*" ExpenseShare : se répartit en
  User "1" --> "0..*" Expense : paie
  User "1" --> "0..*" ExpenseShare : doit
  User "1" --> "0..*" Settlement : émet / reçoit
```

---

## 3. Diagramme de Séquence (Ajout dépense en devise + Cache/API Frankfurter)

```mermaid
sequenceDiagram
  autonumber
  actor U as Membre (React UI)
  participant API as Express Controller (/api/groups/:id/expenses)
  participant Auth as Middleware JWT & Membre
  participant RateSvc as ExchangeRateService
  participant Cache as SQLite (exchange_rate_cache)
  participant Ext as Frankfurter API v2
  participant Money as MoneyService (Centimes)
  participant Repo as ExpenseRepository (Transaction SQL)

  U->>API: POST /api/groups/{id}/expenses (EUR 24.00, EQUAL)
  API->>Auth: Vérifier JWT Bearer + isMember(groupId, userId)
  alt Non authentifié ou non-membre
    Auth-->>U: HTTP 401 / 403
  end

  API->>Money: parseDecimalToCentimes("24.00") -> 2400
  API->>RateSvc: getRateToDzd("EUR")
  RateSvc->>Cache: findCachedRate("EUR", "DZD")

  alt Cache valide (expiresAt > now)
    Cache-->>RateSvc: rateMicros (FRANKFURTER_CACHE)
  else Cache expiré ou absent
    RateSvc->>Ext: GET /v2/rate/EUR/DZD (timeout 4000ms)
    alt Réponse HTTP 200 valide
      Ext-->>RateSvc: { date, rate: 150.39 }
      RateSvc->>Cache: upsertRate(rateMicros=150390000, TTL=6h)
    else Timeout / Panne API externe
      RateSvc-->>RateSvc: Fallback cache expiré ou taux de référence (FALLBACK_CACHE)
    end
  end

  API->>Money: convertToDzdCentimes(2400, rateMicros) -> 360936
  API->>Money: splitEqualExact(360936, participantIds)
  Money-->>API: Parts exactes (somme === 360936)
  API->>Repo: createExpenseWithShares() [BEGIN IMMEDIATE ... COMMIT]
  Repo-->>U: HTTP 201 Created { expense, shares }
```

---

## 4. Diagramme d'États-Transitions (Cycle de vie strict d'un Règlement)

```mermaid
stateDiagram-v2
  [*] --> PROPOSE : createSettlement() [fromUserId != toUserId & montant > 0]

  PROPOSE --> CONFIRME : PATCH /transition (status=CONFIRME)\n[Guard: actor == toUserId || actor == groupOwner]
  PROPOSE --> ANNULE : PATCH /transition (status=ANNULE)\n[Guard: actor in {fromUserId, proposedByUserId, groupOwner}]

  CONFIRME --> [*] : État terminal (impacte le solde net)
  ANNULE --> [*] : État terminal (sans impact sur les soldes)

  note right of CONFIRME
    Toute transition depuis CONFIRME
    ou ANNULE retourne HTTP 409 Conflict.
    Un débiteur qui tente de confirmer
    son propre virement reçoit HTTP 403.
  end note
```

---

## 5. Diagramme d'Activité (Algorithme de Simplification des Dettes)

```mermaid
flowchart TD
  A([Début : members, expenses, settlements]) --> B[Initialiser netBalance = 0 pour chaque membre]
  B --> C[Parcourir les dépenses : +amountDzd au payeur, -shareDzd aux participants]
  C --> D[Parcourir les règlements au statut CONFIRME uniquement]
  D --> E[Ajouter +amount au débiteur fromUser, -amount au bénéficiaire toUser]
  E --> F{Vérifier invariant : SUM netBalance == 0 ?}
  F -- Non --> ERR([Lever erreur d'intégrité arithmétique])
  F -- Oui --> G[Séparer Débiteurs net < 0 et Créditeurs net > 0]
  G --> H[Phase 1 : Apparier les paires exactes debtor.amount == creditor.amount]
  H --> I{Reste-t-il des débiteurs et créditeurs > 0 ?}
  I -- Non --> Z([Retourner liste minimale des virements])
  I -- Oui --> J[Trier débiteurs et créditeurs par montant décroissant]
  J --> K[Transférer min debtor.amount, creditor.amount]
  K --> L[Décrémenter les deux soldes et retirer les soldes nuls]
  L --> I
```

---

## 6. Diagramme de Déploiement (Architecture Physique)

```mermaid
flowchart LR
  Client["Navigateur Client\n(React + Vite SPA)"]
  Frontend["Hébergement Statique\n(Vercel / Cloudflare Pages)"]
  Backend["Serveur Applicatif\n(Express API + /docs + /health\nsur Render Free Tier)"]
  DB[("Base Relationnelle\nSQLite WAL / PostgreSQL Neon")]
  Frankfurter["API Externe Gratuite\napi.frankfurter.dev/v2"]

  Client -- "HTTPS / Chargement SPA" --> Frontend
  Client -- "HTTPS / REST JSON + JWT Bearer" --> Backend
  Backend -- "Requêtes SQL paramétrées" --> DB
  Backend -- "HTTPS GET (Timeout 4s + Cache DB)" --> Frankfurter
```
