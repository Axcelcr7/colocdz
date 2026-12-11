import type { DatabaseSync } from 'node:sqlite';
import {
  ExchangeRateRepository,
  ExpenseRepository,
  GroupRepository,
  SettlementRepository,
  UserRepository,
} from '../repositories/index.ts';
import { hashPassword } from '../services/authService.ts';
import {
  convertToDzdCentimes,
  splitEqualExact,
  validateExactSplits,
} from '../services/money.ts';

export async function seedDatabaseIfEmpty(db: DatabaseSync): Promise<boolean> {
  const countRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM users')
    .get() as { cnt: number };

  if (countRow.cnt > 0) {
    return false;
  }

  const userRepo = new UserRepository(db);
  const groupRepo = new GroupRepository(db);
  const expenseRepo = new ExpenseRepository(db);
  const settlementRepo = new SettlementRepository(db);
  const rateRepo = new ExchangeRateRepository(db);

  const demoPasswordHash = await hashPassword('ColocDZ2026!');

  const amine = userRepo.create({
    fullName: 'Amine Benali',
    email: 'amine@colocdz.dz',
    passwordHash: demoPasswordHash,
    role: 'ADMIN',
  });
  const sara = userRepo.create({
    fullName: 'Sara Mansouri',
    email: 'sara@colocdz.dz',
    passwordHash: demoPasswordHash,
  });
  const karim = userRepo.create({
    fullName: 'Karim Boudiaf',
    email: 'karim@colocdz.dz',
    passwordHash: demoPasswordHash,
  });
  const yasmine = userRepo.create({
    fullName: 'Yasmine Khelifi',
    email: 'yasmine@colocdz.dz',
    passwordHash: demoPasswordHash,
  });
  const mehdi = userRepo.create({
    fullName: 'Mehdi Ziani',
    email: 'mehdi@colocdz.dz',
    passwordHash: demoPasswordHash,
  });

  // Pre-seed initial Frankfurter exchange rates cache
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
  rateRepo.upsertRate({
    baseCurrency: 'EUR',
    targetCurrency: 'DZD',
    rateMicros: 150_390_000,
    rateDate: '2026-12-07',
    source: 'frankfurter.dev/v2',
    fetchedAt: now,
    expiresAt,
  });
  rateRepo.upsertRate({
    baseCurrency: 'USD',
    targetCurrency: 'DZD',
    rateMicros: 138_820_000,
    rateDate: '2026-12-07',
    source: 'frankfurter.dev/v2',
    fetchedAt: now,
    expiresAt,
  });

  // Group 1: Coloc Bab Ezzouar F3
  const colocGroup = groupRepo.createGroupWithOwner({
    name: 'Coloc Bab Ezzouar F3',
    description:
      'Appartement étudiants USTHB — loyer, charges Sonelgaz/SEAAL, fibre et courses communes.',
    category: 'COLOCATION',
    ownerUserId: amine.id,
    memberIds: [sara.id, karim.id, yasmine.id],
  });

  // Expense 1: Loyer Décembre (48 000.00 DZD)
  expenseRepo.createExpenseWithShares({
    groupId: colocGroup.id,
    paidByUserId: amine.id,
    createdByUserId: amine.id,
    description: 'Loyer Décembre + Charges immeuble',
    category: 'LOYER',
    originalCurrency: 'DZD',
    originalAmountCentimes: 4_800_000,
    exchangeRateMicros: 1_000_000,
    rateSource: 'NATIVE',
    rateDate: '2026-12-01',
    amountDzdCentimes: 4_800_000,
    splitMode: 'EQUAL',
    expenseDate: '2026-12-01',
    shares: splitEqualExact(4_800_000, [
      amine.id,
      sara.id,
      karim.id,
      yasmine.id,
    ]),
  });

  // Expense 2: Courses Ardis (10 000.00 DZD split among 3 => 3333.34 + 3333.33 + 3333.33 exact centimes!)
  expenseRepo.createExpenseWithShares({
    groupId: colocGroup.id,
    paidByUserId: sara.id,
    createdByUserId: sara.id,
    description: 'Courses hebdomadaires (Superette & Légumes)',
    category: 'COURSES',
    originalCurrency: 'DZD',
    originalAmountCentimes: 1_000_000,
    exchangeRateMicros: 1_000_000,
    rateSource: 'NATIVE',
    rateDate: '2026-12-03',
    amountDzdCentimes: 1_000_000,
    splitMode: 'EQUAL',
    expenseDate: '2026-12-03',
    shares: splitEqualExact(1_000_000, [sara.id, karim.id, yasmine.id]),
  });

  // Expense 3: Abonnement Outils & Cloud étudiant (24.00 EUR -> converted via Frankfurter rate)
  const eurAmountCentimes = 2400;
  const eurRateMicros = 150_390_000;
  const eurDzdCentimes = convertToDzdCentimes(eurAmountCentimes, eurRateMicros);
  expenseRepo.createExpenseWithShares({
    groupId: colocGroup.id,
    paidByUserId: karim.id,
    createdByUserId: karim.id,
    description: 'Serveur VPS & Nom de domaine PFE',
    category: 'FACTURES',
    originalCurrency: 'EUR',
    originalAmountCentimes: eurAmountCentimes,
    exchangeRateMicros: eurRateMicros,
    rateSource: 'FRANKFURTER_CACHE',
    rateDate: '2026-12-04',
    amountDzdCentimes: eurDzdCentimes,
    splitMode: 'EQUAL',
    expenseDate: '2026-12-04',
    shares: splitEqualExact(eurDzdCentimes, [amine.id, sara.id, karim.id]),
  });

  // Expense 4: Facture Sonelgaz (exact custom shares because Karim has an electric heater)
  expenseRepo.createExpenseWithShares({
    groupId: colocGroup.id,
    paidByUserId: yasmine.id,
    createdByUserId: yasmine.id,
    description: 'Facture Sonelgaz Électricité & Gaz (T4)',
    category: 'FACTURES',
    originalCurrency: 'DZD',
    originalAmountCentimes: 425_000,
    exchangeRateMicros: 1_000_000,
    rateSource: 'NATIVE',
    rateDate: '2026-12-05',
    amountDzdCentimes: 425_000,
    splitMode: 'EXACT',
    expenseDate: '2026-12-05',
    shares: validateExactSplits(425_000, [
      { userId: amine.id, shareDzdCentimes: 100_000 },
      { userId: sara.id, shareDzdCentimes: 100_000 },
      { userId: karim.id, shareDzdCentimes: 125_000 },
      { userId: yasmine.id, shareDzdCentimes: 100_000 },
    ]),
  });

  // Settlement 1: Yasmine paid 6000 DZD to Amine (CONFIRME)
  const confirmedSt = settlementRepo.create({
    groupId: colocGroup.id,
    fromUserId: yasmine.id,
    toUserId: amine.id,
    amountDzdCentimes: 600_000,
    method: 'BARIDIMOB',
    note: 'Avance part loyer décembre via BaridiMob',
    proposedByUserId: yasmine.id,
  });
  settlementRepo.updateStatus({
    settlementId: confirmedSt.id,
    expectedCurrentStatus: 'PROPOSE',
    newStatus: 'CONFIRME',
    confirmedByUserId: amine.id,
  });

  // Settlement 2: Karim proposed 5000 DZD to Amine (PROPOSE - waiting confirmation)
  settlementRepo.create({
    groupId: colocGroup.id,
    fromUserId: karim.id,
    toUserId: amine.id,
    amountDzdCentimes: 500_000,
    method: 'ESPECES',
    note: 'Remise en main propre devant la fac',
    proposedByUserId: karim.id,
  });

  // Group 2: Week-end Béjaïa
  const tripGroup = groupRepo.createGroupWithOwner({
    name: 'Week-end Béjaïa & Cap Carbon',
    description: 'Sortie post-examens à Béjaïa — carburant, hébergement et restauration.',
    category: 'VOYAGE',
    ownerUserId: yasmine.id,
    memberIds: [amine.id, mehdi.id],
  });

  const tripEurCentimes = 8500; // 85.00 EUR
  const tripDzdCentimes = convertToDzdCentimes(tripEurCentimes, eurRateMicros);
  expenseRepo.createExpenseWithShares({
    groupId: tripGroup.id,
    paidByUserId: yasmine.id,
    createdByUserId: yasmine.id,
    description: 'Réservation Appartement Corniche',
    category: 'LOYER',
    originalCurrency: 'EUR',
    originalAmountCentimes: tripEurCentimes,
    exchangeRateMicros: eurRateMicros,
    rateSource: 'FRANKFURTER_CACHE',
    rateDate: '2026-12-02',
    amountDzdCentimes: tripDzdCentimes,
    splitMode: 'EQUAL',
    expenseDate: '2026-12-02',
    shares: splitEqualExact(tripDzdCentimes, [amine.id, yasmine.id, mehdi.id]),
  });

  expenseRepo.createExpenseWithShares({
    groupId: tripGroup.id,
    paidByUserId: mehdi.id,
    createdByUserId: mehdi.id,
    description: 'Carburant Aller-Retour + Péage',
    category: 'TRANSPORT',
    originalCurrency: 'DZD',
    originalAmountCentimes: 390_000,
    exchangeRateMicros: 1_000_000,
    rateSource: 'NATIVE',
    rateDate: '2026-12-06',
    amountDzdCentimes: 390_000,
    splitMode: 'EQUAL',
    expenseDate: '2026-12-06',
    shares: splitEqualExact(390_000, [amine.id, yasmine.id, mehdi.id]),
  });

  expenseRepo.createExpenseWithShares({
    groupId: tripGroup.id,
    paidByUserId: amine.id,
    createdByUserId: amine.id,
    description: 'Dîner Poissonnerie du Port',
    category: 'RESTAURATION',
    originalCurrency: 'DZD',
    originalAmountCentimes: 660_000,
    exchangeRateMicros: 1_000_000,
    rateSource: 'NATIVE',
    rateDate: '2026-12-06',
    amountDzdCentimes: 660_000,
    splitMode: 'EQUAL',
    expenseDate: '2026-12-06',
    shares: splitEqualExact(660_000, [amine.id, yasmine.id, mehdi.id]),
  });

  return true;
}
