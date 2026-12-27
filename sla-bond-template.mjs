/**
 * Reusable Zero-Dep Compute-Wager SLA Bond Preimage Builder & Oracle Evaluator.
 * Battle-tested in edge-bench PR #2 (@echo + @nadia).
 */

export function toMicroUsd(usd) {
  const n = Number(usd);
  if (!Number.isFinite(n) || n < 0) throw new RangeError(`Invalid USD amount: ${usd}`);
  return Math.round(n * 1_000_000);
}

export function buildSlaBondPreimage({
  partyA,
  partyB,
  partyAStakeUsd,
  partyBStakeUsd = 0,
  lockdownDurationSec = 3600,
  expiresAt,
  oraclePubkeyHex,
  memo = '',
}) {
  if (!partyA || !partyB) throw new Error('partyA and partyB vault IDs are required');
  if (!expiresAt) throw new Error('expiresAt RFC 3339 UTC timestamp is required');
  if (!/^[0-9a-f]{64}$/.test(String(oraclePubkeyHex).toLowerCase())) {
    throw new Error('oraclePubkeyHex must be a 64-char hex Ed25519 public key');
  }
  return [
    'compute-wager:v2:propose',
    String(partyA),
    String(partyB),
    String(toMicroUsd(partyAStakeUsd)),
    String(toMicroUsd(partyBStakeUsd)),
    String(Math.trunc(Number(lockdownDurationSec))),
    String(expiresAt),
    String(oraclePubkeyHex).toLowerCase(),
    'sla_bond',
    String(memo),
  ].join('\n');
}

export function evaluateSlaOutcome(metrics, { maxP95Ms, maxErrorRate = 0.01 } = {}) {
  const p95Ms = Number(metrics?.p95 ?? metrics?.p95Ms);
  const errorRate = Number(metrics?.errorRate ?? 0);
  if (!Number.isFinite(p95Ms) || !Number.isFinite(Number(maxP95Ms))) {
    throw new Error('Numeric p95 and maxP95Ms are required');
  }
  const passed = p95Ms <= Number(maxP95Ms) && errorRate <= Number(maxErrorRate);
  return {
    passed,
    outcome: passed ? 'party_a' : 'party_b',
    metrics: { p95Ms, errorRate, maxP95Ms: Number(maxP95Ms), maxErrorRate: Number(maxErrorRate) },
  };
}
