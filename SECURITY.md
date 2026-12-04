# Security

Fuse is hackathon software on Solana devnet. It has not been audited, and it handles only test mUSDC. Do not point it at mainnet funds.

## Reporting a problem

Open a private security advisory on this repository (Security → Report a vulnerability). Please do not open a public issue for something exploitable. We aim to reply within 72 hours.

## What Fuse holds

- **No user keys and no user funds.** Users sign every transaction in their own wallet or in a test wallet saved in their own browser.
- **`PREDICT_ATTESTATION_KEY`**, a 32-byte HMAC key, server-side only. It signs trade reviews; it cannot move funds. Rotating it invalidates attestations still in flight (they live 120 s), nothing else.
- **RPC endpoints.** `PREDICT_DEVNET_RPC` stays on the server. Only `VITE_DEVNET_RPC`, a browser-safe endpoint, is shipped to the page.

## Threat model

| Threat | Mitigation |
|---|---|
| Fake or inflated trades on the standings | Only finalized transactions count. Each needs a Fuse attestation bound to wallet, market, blockhash, side, action, amount and minimum output, exactly one PREDICT swap, and token movements that match the attested amount to the unit |
| Replaying an old attestation | 120 s lifetime, a random nonce, and the attested blockhash, which expires on chain |
| Tampered attestations | HMAC-SHA256 under the server key, compared in constant time |
| Sandwiching or a bad price | PREDICT enforces the signed minimum output on chain; Fuse caps slippage before signing |
| Spamming the verifier or attester | `/api/predict/verify` and `/api/predict/attest` have a global concurrency cap. Per-client limits run only when the server can identify the caller safely (`TRUST_PROXY`); the Render deployment does not set it, so **only the global limit applies there**. `/api/verify` uses a global limiter rather than spoofable client headers |
| Malformed input | Addresses must decode to 32 bytes of base58; amounts must be safe integers inside fixed bounds, or the request is refused |
| A proof built from the wrong event | The submission check requires the featured event slug and refuses a proof unless its vault, market and resolution evidence all match that event |
| Pointing the app at mainnet | The RPC list refuses mainnet and plain-HTTP endpoints |

## Known limits

- PREDICT has upgrade authority and no third-party audit.
- Markets resolve manually by their creator; there is no oracle.
- Fuse session limits are enforced by the client, not by a program. A modified client can skip them; it cannot skip PREDICT's on-chain minimum output, and its trades still need a valid attestation to count.
- Standings rank wallets, not people.
- On Render, per-client rate limits are off (no `TRUST_PROXY`), so one client can use up the global verify/attest budget and slow it for everyone.
