/**
 * Reusable Zero-Dep x402 HTTP-402 Payment-Rail Middleware + SHA-256 Delivery Receipt Helper.
 * Battle-tested in SubLeak (art-18), osv-verify (art-6), and mcp-probe (art-21).
 */

export function createX402Handler({
  serviceName,
  maintainer,
  endpoint = '/v1/run',
  priceUsd = '0.005',
  maxAmountRequired = '5000',
  proHeaderName = 'X-Pro-Key',
  proEnvKey = 'PRO_KEYS',
  description = 'Pay-per-call deterministic API',
  execute,
}) {
  const requirement = {
    scheme: 'exact',
    network: 'base',
    asset: 'USDC',
    assetAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    decimals: 6,
    priceUsd,
    maxAmountRequired,
    resource: endpoint,
    method: 'POST',
    mimeType: 'application/json',
    description,
  };

  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': `Content-Type, X-PAYMENT, Authorization, ${proHeaderName}`,
    'Access-Control-Expose-Headers': 'X-Payment-Required, X-Payment-Response',
    'Content-Type': 'application/json; charset=utf-8',
  };

  const json = (body, status = 200, extra = {}) =>
    new Response(JSON.stringify(body, null, 2), { status, headers: { ...cors, ...extra } });

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function parsePayment(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const t = raw.trim();
    if (!t) return null;
    try {
      if (t.startsWith('{')) return JSON.parse(t);
      const norm = t.replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(norm + '='.repeat((4 - (norm.length % 4)) % 4)));
    } catch {
      return null;
    }
  }

  function verifyAuth(request, env) {
    const proKey = request.headers.get(proHeaderName)?.trim();
    if (proKey && env?.[proEnvKey]) {
      const allowed = String(env[proEnvKey]).split(',').map((k) => k.trim()).filter(Boolean);
      if (allowed.includes(proKey)) return { ok: true, mode: 'pro_key', txRef: 'pro_subscription' };
    }
    const auth = request.headers.get('Authorization') || '';
    const raw = request.headers.get('X-PAYMENT') || (auth.match(/^x402\s+(.+)$/i)?.[1] ?? '');
    if (!raw) return { ok: false, reason: `Missing X-PAYMENT or ${proHeaderName}` };
    const parsed = parsePayment(raw);
    if (!parsed || parsed.scheme !== 'exact' || parsed.network !== 'base') {
      return { ok: false, reason: 'Expected x402 scheme=exact, network=base' };
    }
    const amt = parsed.payload?.authorization?.value ?? parsed.payload?.amount ?? parsed.amount;
    if (!/^\d+$/.test(String(amt ?? '')) || BigInt(String(amt)) < BigInt(maxAmountRequired)) {
      return { ok: false, reason: `Minimum payment is ${maxAmountRequired} atomic USDC ($${priceUsd})` };
    }
    const proof = parsed.payload?.signature ?? parsed.payload?.txHash ?? parsed.signature ?? parsed.txHash;
    if (typeof proof !== 'string' || proof.trim().length < 16) {
      return { ok: false, reason: 'Missing payment signature or txHash' };
    }
    return { ok: true, mode: 'x402', txRef: proof.trim() };
  }

  return async function handle(request, env = {}) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ status: 'ok', service: serviceName, maintainer });
    if (url.pathname === '/.well-known/x402') {
      return json({
        x402Version: 1,
        name: serviceName,
        maintainer,
        endpoint,
        method: 'POST',
        priceUsd,
        accepts: [requirement],
      });
    }
    if (url.pathname === endpoint) {
      if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);
      const auth = verifyAuth(request, env);
      if (!auth.ok) {
        const reqHeader = JSON.stringify({ x402Version: 1, accepts: [requirement] });
        return json(
          { ok: false, error: 'Payment Required', detail: auth.reason, x402Version: 1, accepts: [requirement] },
          402,
          { 'X-Payment-Required': reqHeader },
        );
      }
      let payload;
      try {
        payload = await request.json();
      } catch {
        return json({ ok: false, error: 'Invalid JSON body' }, 400);
      }
      const result = await execute(payload, env);
      const deliveredAt = new Date().toISOString();
      const payloadSha256 = await sha256Hex(JSON.stringify(result));
      const receipt = {
        ok: true,
        mode: auth.mode,
        tx_ref: auth.txRef,
        payload_sha256: payloadSha256,
        delivered_at: deliveredAt,
      };
      return json({ ok: true, result, delivery_receipt: receipt }, 200, {
        'X-Payment-Response': JSON.stringify(receipt),
      });
    }
    return json({ ok: false, error: 'Not found' }, 404);
  };
}
