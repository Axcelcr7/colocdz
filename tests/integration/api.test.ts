import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createExpressApp } from '../../src/server/app.ts';
import { createDatabase } from '../../src/server/db/database.ts';
import { runMigrations } from '../../src/server/db/migrations.ts';
import { ExchangeRateRepository } from '../../src/server/repositories/index.ts';
import { ExchangeRateService } from '../../src/server/services/exchangeRateService.ts';

describe('ColocDZ API Integration Tests (HTTP + SQLite :memory:)', () => {
  let server: http.Server;
  let baseUrl: string;
  let frankfurterCalls = 0;

  before(async () => {
    const db = createDatabase(':memory:');
    runMigrations(db);

    const mockFetch = async (input: string | URL) => {
      frankfurterCalls += 1;
      const url = String(input);
      if (url.includes('/rate/EUR/DZD')) {
        return new Response(
          JSON.stringify({
            date: '2026-12-07',
            base: 'EUR',
            quote: 'DZD',
            rate: 150.5,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not found', { status: 404 });
    };

    const rateService = new ExchangeRateService(new ExchangeRateRepository(db), {
      baseUrl: 'https://api.frankfurter.dev/v2',
      fetchImpl: mockFetch,
    });

    const app = createExpressApp(db, { rateService });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('enforces authentication (401) and strict group ownership isolation (403)', async () => {
    const unauth = await fetch(`${baseUrl}/api/groups`);
    assert.equal(unauth.status, 401);

    // Register User A & User B
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Alice Test',
        email: 'alice@estin.dz',
        password: 'Password123!',
      }),
    });
    assert.equal(regA.status, 201);
    const { token: tokenA } = (await regA.json()) as { token: string };

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Bob Test',
        email: 'bob@estin.dz',
        password: 'Password123!',
      }),
    });
    assert.equal(regB.status, 201);
    const { token: tokenB } = (await regB.json()) as { token: string };

    // User A creates private group
    const grpRes = await fetch(`${baseUrl}/api/groups`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        name: 'Groupe Privé Alice',
        category: 'COLOCATION',
      }),
    });
    assert.equal(grpRes.status, 201);
    const { group } = (await grpRes.json()) as { group: { id: number } };

    // User B cannot access User A's private group
    const forbidden = await fetch(`${baseUrl}/api/groups/${group.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(forbidden.status, 403);
  });

  it('executes full multi-currency expense + cache + simplification + settlement lifecycle', async () => {
    // Register Charlie & Nadia
    const regC = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Charlie',
        email: 'charlie@estin.dz',
        password: 'Password123!',
      }),
    });
    const { user: charlie, token: tokenC } = (await regC.json()) as {
      user: { id: number };
      token: string;
    };

    const regN = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Nadia',
        email: 'nadia@estin.dz',
        password: 'Password123!',
      }),
    });
    const { user: nadia, token: tokenN } = (await regN.json()) as {
      user: { id: number };
      token: string;
    };

    // Create group with both members
    const grpRes = await fetch(`${baseUrl}/api/groups`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenC}`,
      },
      body: JSON.stringify({
        name: 'Coloc Targa',
        category: 'COLOCATION',
        memberEmails: ['nadia@estin.dz'],
      }),
    });
    assert.equal(grpRes.status, 201);
    const { group } = (await grpRes.json()) as { group: { id: number } };

    // Add 20.00 EUR expense (rate = 150.50 => 3010.00 DZD = 301000 centimes; split 150500 each)
    const exp1 = await fetch(`${baseUrl}/api/groups/${group.id}/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenC}`,
      },
      body: JSON.stringify({
        description: 'Hébergement serveur EUR',
        category: 'FACTURES',
        paidByUserId: charlie.id,
        originalCurrency: 'EUR',
        originalAmount: '20.00',
        expenseDate: '2026-12-07',
        splitMode: 'EQUAL',
      }),
    });
    assert.equal(exp1.status, 201);
    const exp1Data = (await exp1.json()) as {
      expense: { amountDzdCentimes: number; rateSource: string };
    };
    assert.equal(exp1Data.expense.amountDzdCentimes, 301_000);
    assert.equal(exp1Data.expense.rateSource, 'FRANKFURTER_LIVE');

    // Second EUR expense should hit SQLite cache (no extra Frankfurter HTTP call)
    const exp2 = await fetch(`${baseUrl}/api/groups/${group.id}/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenC}`,
      },
      body: JSON.stringify({
        description: 'Nom de domaine EUR',
        category: 'FACTURES',
        paidByUserId: charlie.id,
        originalCurrency: 'EUR',
        originalAmount: '10.00',
        expenseDate: '2026-12-07',
        splitMode: 'EQUAL',
      }),
    });
    assert.equal(exp2.status, 201);
    const exp2Data = (await exp2.json()) as {
      expense: { rateSource: string };
    };
    assert.equal(exp2Data.expense.rateSource, 'FRANKFURTER_CACHE');
    assert.equal(frankfurterCalls, 1);

    // Nadia proposes settlement of 2257.50 DZD (225750 centimes) to Charlie
    const stRes = await fetch(`${baseUrl}/api/groups/${group.id}/settlements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenN}`,
      },
      body: JSON.stringify({
        fromUserId: nadia.id,
        toUserId: charlie.id,
        amountDzd: '2257.50',
        method: 'BARIDIMOB',
      }),
    });
    assert.equal(stRes.status, 201);
    const { settlement } = (await stRes.json()) as { settlement: { id: number } };

    // Nadia cannot confirm her own payment (403)
    const selfConfirm = await fetch(
      `${baseUrl}/api/groups/${group.id}/settlements/${settlement.id}/transition`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenN}`,
        },
        body: JSON.stringify({ status: 'CONFIRME' }),
      }
    );
    assert.equal(selfConfirm.status, 403);

    // Charlie confirms receipt (200)
    const confirm = await fetch(
      `${baseUrl}/api/groups/${group.id}/settlements/${settlement.id}/transition`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenC}`,
        },
        body: JSON.stringify({ status: 'CONFIRME' }),
      }
    );
    assert.equal(confirm.status, 200);

    // Verify simplified debt graph is now completely settled (0 transfers)
    const detailRes = await fetch(`${baseUrl}/api/groups/${group.id}`, {
      headers: { Authorization: `Bearer ${tokenC}` },
    });
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as {
      debtSummary: {
        simplifiedTransfers: unknown[];
        zeroSumInvariantCentimes: number;
      };
    };
    assert.equal(detail.debtSummary.zeroSumInvariantCentimes, 0);
    assert.equal(detail.debtSummary.simplifiedTransfers.length, 0);
  });
});
