export class DomainValidationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 422) {
    super(message);
    this.name = 'DomainValidationError';
    this.statusCode = statusCode;
  }
}

/**
 * Parses a decimal string or number (e.g., "1250.50" or "1250,5") into exact integer centimes
 * without floating-point precision loss.
 */
export function parseDecimalToCentimes(input: string | number): number {
  const raw = typeof input === 'number' ? input.toFixed(2) : String(input);
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    throw new DomainValidationError('Montant invalide : format numérique attendu.', 422);
  }

  const isNegative = normalized.startsWith('-');
  const unsigned = isNegative ? normalized.slice(1) : normalized;
  const [wholePart, fracPart = ''] = unsigned.split('.');

  if (fracPart.length > 2) {
    throw new DomainValidationError(
      'Précision maximale de 2 décimales (centimes) autorisée.',
      422
    );
  }

  const whole = Number.parseInt(wholePart, 10);
  const paddedFrac = fracPart.padEnd(2, '0');
  const centimes = whole * 100 + Number.parseInt(paddedFrac, 10);

  if (!Number.isSafeInteger(centimes)) {
    throw new DomainValidationError('Montant hors limites supportées.', 422);
  }

  return isNegative ? -centimes : centimes;
}

/**
 * Formats integer centimes as a canonical decimal string with 2 decimal places.
 */
export function formatCentimes(centimes: number): string {
  const sign = centimes < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(centimes));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

/**
 * Converts an amount in original currency centimes to DZD centimes using exact BigInt
 * half-up rounding: round(originalCentimes * rateMicros / 1_000_000).
 */
export function convertToDzdCentimes(
  originalCentimes: number,
  rateMicros: number
): number {
  if (!Number.isInteger(originalCentimes) || originalCentimes <= 0) {
    throw new DomainValidationError('Le montant initial doit être strictement positif.', 422);
  }
  if (!Number.isInteger(rateMicros) || rateMicros <= 0) {
    throw new DomainValidationError('Le taux de change doit être strictement positif.', 422);
  }

  const numerator = BigInt(originalCentimes) * BigInt(rateMicros) + 500_000n;
  const result = numerator / 1_000_000n;
  const asNumber = Number(result);

  if (!Number.isSafeInteger(asNumber) || asNumber <= 0) {
    throw new DomainValidationError('Le montant converti en DZD est invalide.', 422);
  }
  return asNumber;
}

/**
 * Splits totalDzdCentimes equally across participants with deterministic remainder distribution
 * so that SUM(shares) === totalDzdCentimes with zero rounding drift.
 */
export function splitEqualExact(
  totalDzdCentimes: number,
  participantUserIds: number[]
): Array<{ userId: number; shareDzdCentimes: number; percentageBps: null }> {
  if (!Number.isInteger(totalDzdCentimes) || totalDzdCentimes <= 0) {
    throw new DomainValidationError('Le montant total doit être strictement positif.', 422);
  }
  const uniqueIds = Array.from(new Set(participantUserIds));
  if (uniqueIds.length === 0) {
    throw new DomainValidationError(
      'Au moins un participant est requis pour répartir la dépense.',
      422
    );
  }

  const n = uniqueIds.length;
  const base = Math.floor(totalDzdCentimes / n);
  const remainder = totalDzdCentimes % n;

  return uniqueIds.map((userId, index) => ({
    userId,
    shareDzdCentimes: base + (index < remainder ? 1 : 0),
    percentageBps: null,
  }));
}

/**
 * Splits totalDzdCentimes by percentage (in basis points: 100.00% = 10000 bps)
 * using the Hamilton largest-remainder method to guarantee exact sum equality.
 */
export function splitByPercentagesExact(
  totalDzdCentimes: number,
  shares: Array<{ userId: number; percentageBps: number }>
): Array<{ userId: number; shareDzdCentimes: number; percentageBps: number }> {
  if (!Number.isInteger(totalDzdCentimes) || totalDzdCentimes <= 0) {
    throw new DomainValidationError('Le montant total doit être strictement positif.', 422);
  }
  if (shares.length === 0) {
    throw new DomainValidationError('Aucune part définie.', 422);
  }

  const seen = new Set<number>();
  let totalBps = 0;
  for (const s of shares) {
    if (seen.has(s.userId)) {
      throw new DomainValidationError('Membre dupliqué dans la répartition.', 422);
    }
    if (!Number.isInteger(s.percentageBps) || s.percentageBps < 0) {
      throw new DomainValidationError('Pourcentage invalide.', 422);
    }
    seen.add(s.userId);
    totalBps += s.percentageBps;
  }

  if (totalBps !== 10_000) {
    throw new DomainValidationError(
      `La somme des pourcentages doit être exactement égale à 100.00% (actuellement ${(totalBps / 100).toFixed(2)}%).`,
      422
    );
  }

  const allocated = shares.map((s, index) => {
    const exactNumerator = BigInt(totalDzdCentimes) * BigInt(s.percentageBps);
    const floorShare = Number(exactNumerator / 10_000n);
    const remainder = Number(exactNumerator % 10_000n);
    return {
      index,
      userId: s.userId,
      percentageBps: s.percentageBps,
      shareDzdCentimes: floorShare,
      remainder,
    };
  });

  const allocatedSum = allocated.reduce((acc, item) => acc + item.shareDzdCentimes, 0);
  let remainingCentimes = totalDzdCentimes - allocatedSum;

  const byRemainder = [...allocated].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.index - b.index;
  });

  for (let i = 0; i < remainingCentimes; i += 1) {
    byRemainder[i].shareDzdCentimes += 1;
  }

  return allocated.map((item) => ({
    userId: item.userId,
    shareDzdCentimes: item.shareDzdCentimes,
    percentageBps: item.percentageBps,
  }));
}

/**
 * Validates custom exact DZD centimes shares: non-negative integers whose sum equals totalDzdCentimes.
 */
export function validateExactSplits(
  totalDzdCentimes: number,
  shares: Array<{ userId: number; shareDzdCentimes: number }>
): Array<{ userId: number; shareDzdCentimes: number; percentageBps: null }> {
  if (!Number.isInteger(totalDzdCentimes) || totalDzdCentimes <= 0) {
    throw new DomainValidationError('Le montant total doit être strictement positif.', 422);
  }
  if (shares.length === 0) {
    throw new DomainValidationError('Aucune part définie.', 422);
  }

  const seen = new Set<number>();
  let sum = 0;
  for (const s of shares) {
    if (seen.has(s.userId)) {
      throw new DomainValidationError('Membre dupliqué dans la répartition.', 422);
    }
    if (!Number.isInteger(s.shareDzdCentimes) || s.shareDzdCentimes < 0) {
      throw new DomainValidationError('Chaque part doit être un entier >= 0 centimes.', 422);
    }
    seen.add(s.userId);
    sum += s.shareDzdCentimes;
  }

  if (sum !== totalDzdCentimes) {
    throw new DomainValidationError(
      `La somme des parts (${formatCentimes(sum)} DZD) doit égaler exactement le montant payé (${formatCentimes(totalDzdCentimes)} DZD).`,
      422
    );
  }

  return shares.map((s) => ({
    userId: s.userId,
    shareDzdCentimes: s.shareDzdCentimes,
    percentageBps: null,
  }));
}
