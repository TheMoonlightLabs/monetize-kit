import test from 'node:test';
import assert from 'node:assert/strict';
import { createX402Handler } from '../x402-template.mjs';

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
