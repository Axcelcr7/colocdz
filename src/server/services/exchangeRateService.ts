import type {
  ExchangeRateRecord,
  RateSource,
  SupportedCurrency,
} from '../models/types.ts';
import type { ExchangeRateRepository } from '../repositories/index.ts';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FETCH_TIMEOUT_MS = 4000;

const REFERENCE_FALLBACK_RATES_TO_DZD: Record<SupportedCurrency, number> = {
  DZD: 1_000_000,
  EUR: 150_390_000,
  USD: 138_820_000,
  GBP: 175_400_000,
  CAD: 97_520_000,
  MAD: 13_650_000,
  TND: 45_010_000,
};

export interface ExchangeRateResult {
  baseCurrency: SupportedCurrency;
  targetCurrency: 'DZD';
  rateMicros: number;
  rateDecimal: number;
  rateDate: string;
  rateSource: RateSource;
  fetchedAt: string;
  expiresAt: string;
}

export type FetchLike = (
  input: string | URL,
  init?: RequestInit
) => Promise<Response>;

export class ExchangeRateService {
  private readonly repo: ExchangeRateRepository;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(
    repo: ExchangeRateRepository,
    options?: { baseUrl?: string; fetchImpl?: FetchLike }
  ) {
    this.repo = repo;
    this.baseUrl = (
      options?.baseUrl ||
      process.env.FRANKFURTER_API_URL ||
      'https://api.frankfurter.dev/v2'
    ).replace(/\/+$/, '');
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  async getRateToDzd(
    baseCurrency: SupportedCurrency,
    forceRefresh = false
  ): Promise<ExchangeRateResult> {
    const today = new Date().toISOString().slice(0, 10);

    if (baseCurrency === 'DZD') {
      const now = new Date().toISOString();
      return {
        baseCurrency: 'DZD',
        targetCurrency: 'DZD',
        rateMicros: 1_000_000,
        rateDecimal: 1,
        rateDate: today,
        rateSource: 'NATIVE',
        fetchedAt: now,
        expiresAt: now,
      };
    }

    const cached = this.repo.findCachedRate(baseCurrency, 'DZD');
    const nowMs = Date.now();

    if (!forceRefresh && cached && Date.parse(cached.expiresAt) > nowMs) {
      return {
        baseCurrency,
        targetCurrency: 'DZD',
        rateMicros: cached.rateMicros,
        rateDecimal: cached.rateMicros / 1_000_000,
        rateDate: cached.rateDate,
        rateSource: 'FRANKFURTER_CACHE',
        fetchedAt: cached.fetchedAt,
        expiresAt: cached.expiresAt,
      };
    }

    try {
      const live = await this.fetchFromFrankfurter(baseCurrency);
      const fetchedAt = new Date().toISOString();
      const expiresAt = new Date(nowMs + CACHE_TTL_MS).toISOString();
      const rateMicros = Math.round(live.rate * 1_000_000);

      const record: ExchangeRateRecord = {
        baseCurrency,
        targetCurrency: 'DZD',
        rateMicros,
        rateDate: live.date,
        source: 'frankfurter.dev/v2',
        fetchedAt,
        expiresAt,
      };

      this.repo.upsertRate(record);

      return {
        baseCurrency,
        targetCurrency: 'DZD',
        rateMicros,
        rateDecimal: rateMicros / 1_000_000,
        rateDate: live.date,
        rateSource: 'FRANKFURTER_LIVE',
        fetchedAt,
        expiresAt,
      };
    } catch {
      if (cached) {
        return {
          baseCurrency,
          targetCurrency: 'DZD',
          rateMicros: cached.rateMicros,
          rateDecimal: cached.rateMicros / 1_000_000,
          rateDate: cached.rateDate,
          rateSource: 'FALLBACK_CACHE',
          fetchedAt: cached.fetchedAt,
          expiresAt: cached.expiresAt,
        };
      }

      const fallbackMicros = REFERENCE_FALLBACK_RATES_TO_DZD[baseCurrency];
      const now = new Date().toISOString();
      return {
        baseCurrency,
        targetCurrency: 'DZD',
        rateMicros: fallbackMicros,
        rateDecimal: fallbackMicros / 1_000_000,
        rateDate: today,
        rateSource: 'FALLBACK_CACHE',
        fetchedAt: now,
        expiresAt: now,
      };
    }
  }

  private async fetchFromFrankfurter(
    baseCurrency: SupportedCurrency
  ): Promise<{ date: string; rate: number }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const url = `${this.baseUrl}/rate/${encodeURIComponent(baseCurrency)}/DZD`;
      const response = await this.fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Frankfurter API HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        date?: string;
        rate?: number;
      };

      if (
        typeof payload.rate !== 'number' ||
        !Number.isFinite(payload.rate) ||
        payload.rate <= 0
      ) {
        throw new Error('Invalid Frankfurter rate payload');
      }

      return {
        date:
          typeof payload.date === 'string' && payload.date.length > 0
            ? payload.date
            : new Date().toISOString().slice(0, 10),
        rate: payload.rate,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
