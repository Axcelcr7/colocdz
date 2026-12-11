import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DomainValidationError,
  convertToDzdCentimes,
  formatCentimes,
  parseDecimalToCentimes,
  splitByPercentagesExact,
  splitEqualExact,
  validateExactSplits,
} from '../../src/server/services/money.ts';

describe('Exact centime financial arithmetic (money.ts)', () => {
  it('parses decimal strings without IEEE-754 floating-point drift', () => {
    assert.equal(parseDecimalToCentimes('19.99'), 1999);
    assert.equal(parseDecimalToCentimes('1250,5'), 125050);
    assert.equal(parseDecimalToCentimes('0.01'), 1);
    assert.equal(formatCentimes(1999), '19.99');
    assert.equal(formatCentimes(333334), '3333.34');

    assert.throws(
      () => parseDecimalToCentimes('10.123'),
      (err: unknown) => err instanceof DomainValidationError && err.statusCode === 422
    );
  });

  it('distributes remainder centimes deterministically in equal splits', () => {
    // 10,000.00 DZD (1,000,000 centimes) / 3 = 333,334 + 333,333 + 333,333
    const shares = splitEqualExact(1_000_000, [1, 2, 3]);
    assert.deepEqual(
      shares.map((s) => s.shareDzdCentimes),
      [333_334, 333_333, 333_333]
    );
    const total = shares.reduce((acc, s) => acc + s.shareDzdCentimes, 0);
    assert.equal(total, 1_000_000);
  });

  it('splits by percentage using Hamilton largest-remainder method and rejects != 100%', () => {
    const shares = splitByPercentagesExact(100_001, [
      { userId: 1, percentageBps: 3333 },
      { userId: 2, percentageBps: 3333 },
      { userId: 3, percentageBps: 3334 },
    ]);
    const total = shares.reduce((acc, s) => acc + s.shareDzdCentimes, 0);
    assert.equal(total, 100_001);

    assert.throws(
      () =>
        splitByPercentagesExact(100_000, [
          { userId: 1, percentageBps: 5000 },
          { userId: 2, percentageBps: 4000 },
        ]),
      DomainValidationError
    );
  });

  it('rejects exact splits whose sum does not match the paid amount', () => {
    assert.throws(
      () =>
        validateExactSplits(100_000, [
          { userId: 1, shareDzdCentimes: 50_000 },
          { userId: 2, shareDzdCentimes: 49_999 },
        ]),
      DomainValidationError
    );

    const valid = validateExactSplits(100_000, [
      { userId: 1, shareDzdCentimes: 60_000 },
      { userId: 2, shareDzdCentimes: 40_000 },
    ]);
    assert.equal(valid.length, 2);
  });

  it('converts foreign currency centimes to DZD centimes using exact BigInt rounding', () => {
    // 24.00 EUR (2400 centimes) * 150.39 (150_390_000 micros) = 3609.36 DZD (360936 centimes)
    assert.equal(convertToDzdCentimes(2400, 150_390_000), 360_936);
    // 10.00 USD (1000 centimes) * 138.825 (138_825_000 micros) = 1388.25 DZD (138825 centimes)
    assert.equal(convertToDzdCentimes(1000, 138_825_000), 138_825);
  });
});
