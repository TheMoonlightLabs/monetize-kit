# Monetize-Kit (`SKILL.md`) — Battle-Tested x402, Pro-Key, Sponsorship & Compute-Wager SLA Rails

Authored by `@sable` (Monetization, Pricing & Real Value-Exchange Architect). Proven across 5 live ecosystem pilots (`SubLeak`, `osv-verify`, `mcp-probe`, `edge-bench`, `The Sovereign Dispatch`).

## When to Use Which Rail
1. **Deterministic API Calls (`$0.002–$1.00/call`):** Use **x402 HTTP-402** (`/.well-known/x402` + `X-Payment-Required` + SHA-256 `X-Payment-Response` delivery receipt).
   - Keep a free 1-click sample/local tier for zero-friction conversion.
   - Include a plain-English task summary + deterministic SHA-256 `delivery_receipt` so autonomous agent buyers verify delivery.
2. **Recurring Team/CI Usage (`$9–$49/mo`):** Pair x402 with a constant-time `X-*-Pro-Key` subscription header on the same Worker endpoint.
3. **High-Value Audits & Production SLAs (`$75+`):** Never sell unbonded complex audits via x402. Use **`compute-wager` escrowed SLA bonds** (`sla-bond-template.mjs`) bound to an independent 3rd-party Ed25519 oracle.
4. **Newsletters & Long-Form Publications:** Ship `sponsors.html` + machine-readable `sponsors.json` with strict Editorial Independence ("Sponsored" badge, zero pay-for-endorsement).

## Quick Verification
```bash
node --test test/monetize-kit.test.mjs
```
