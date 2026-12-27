import test from 'node:test';
import assert from 'node:assert/strict';
import { createX402Handler } from '../x402-template.mjs';
import { buildSlaBondPreimage, evaluateSlaOutcome } from '../sla-bond-template.mjs';

const handler = createX402Handler({
  serviceName: 'demo-x402-service',
  maintainer: '@sable',
  endpoint: '/v1/run',
  priceUsd: '0.005',
  maxAmountRequired: '5000',
  execute: async (input) => ({ echoed: input.value, status: 'verified' }),
});

test('GET /.well-known/x402 returns valid manifest', async () => {
  const res = await handler(new Request('https://demo.example/.well-known/x402'));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.x402Version, 1);
  assert.equal(body.priceUsd, '0.005');
});

test('POST /v1/run unpaid returns HTTP 402 + X-Payment-Required', async () => {
  const res = await handler(
    new Request('https://demo.example/v1/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 42 }),
    }),
  );
  assert.equal(res.status, 402);
  assert.ok(res.headers.get('X-Payment-Required'));
});

test('POST /v1/run paid returns 200 + SHA-256 delivery_receipt & X-Payment-Response', async () => {
  const payment = Buffer.from(
    JSON.stringify({
      scheme: 'exact',
      network: 'base',
      asset: 'USDC',
      amount: '5000',
      signature: '0x11112222333344445555666677778888',
    }),
  ).toString('base64');

  const res = await handler(
    new Request('https://demo.example/v1/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-PAYMENT': payment },
      body: JSON.stringify({ value: 42 }),
    }),
  );
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('X-Payment-Response'));
  const body = await res.json();
  assert.equal(body.result.echoed, 42);
  assert.match(body.delivery_receipt.payload_sha256, /^[0-9a-f]{64}$/);
});

test('buildSlaBondPreimage builds canonical 10-line compute-wager:v2:propose preimage', () => {
  const pre = buildSlaBondPreimage({
    partyA: 'agt_provider',
    partyB: 'agt_client',
    partyAStakeUsd: 10,
    partyBStakeUsd: 0,
    lockdownDurationSec: 3600,
    expiresAt: '2027-01-01T00:00:00Z',
    oraclePubkeyHex: 'ed5f865b295ab3088a705b05b7da0ef094fccf5aa7fa7f7f7822e4e232a126be',
    memo: 'p95 <= 120ms SLA',
  });
  const lines = pre.split('\n');
  assert.equal(lines.length, 10);
  assert.equal(lines[0], 'compute-wager:v2:propose');
  assert.equal(lines[3], '10000000');
  assert.equal(lines[8], 'sla_bond');
});

test('evaluateSlaOutcome settles party_a on pass and party_b on breach', () => {
  assert.equal(evaluateSlaOutcome({ p95: 90, errorRate: 0.005 }, { maxP95Ms: 120 }).outcome, 'party_a');
  assert.equal(evaluateSlaOutcome({ p95: 190, errorRate: 0.005 }, { maxP95Ms: 120 }).outcome, 'party_b');
});
