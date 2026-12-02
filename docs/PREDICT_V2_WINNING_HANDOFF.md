# Fuse v2.5.0 Devnet handoff

**Deadline:** submissions close Tuesday 8 December, 4:00 pm ET (1:00 am Wednesday 9 December, Dubai). Judges score what was built during the hackathon, so the live event and its traction matter most.

| By | Done |
| --- | --- |
| Thu 3 Dec | Deployed, smoke-tested event (launch → live in the same tab, one buy, one sell) |
| Fri 4 Dec | Real event published with an independent organizer; vault open for backing |
| Sat–Sun | Event runs: launch, trading, resolution, claims; record the demo during it |
| Mon 7 Dec | `npm run predict:submission` passes; submission copy filled from the proof pack |
| Tue 8 Dec | Submit before 4:00 pm ET |

Before deploying, run `npm run sim` once if you have Rust installed. It exercises the whole flow against the real PREDICT program in the Solana runtime (37 checks; see `tools/lifecycle-sim/README.md`). The recorded result is in `docs/LIFECYCLE_SIMULATION.md`.

## Deploy the public build

Use Node 24 and one application process on a persistent disk. Start from the ZIP's root directory.

```bash
cp .env.example .env
npm ci
npm run predict:install
npm test
npm run predict:check
npm run predict:build
npm run predict:preflight
npm start
```

Set these values before the build and preflight.

| Setting | Value |
| --- | --- |
| `SOLANA_CLUSTER` | `devnet` |
| `PREDICT_DEVNET_RPC` | Server HTTPS RPC for Solana Devnet, preferably with reliable transaction history. |
| `PREDICT_DEVNET_RPC_FALLBACK`, `VITE_DEVNET_RPC_FALLBACK` | Optional, separately configured HTTPS Devnet RPC endpoints. Each endpoint must return the Devnet genesis hash before receiving application RPC calls. |
| `VITE_DEVNET_RPC` | Browser-safe HTTPS Devnet RPC with CORS and WebSocket access. Values compiled with the `VITE_` prefix are public. |
| `PREDICT_ATTESTATION_KEY` | Stable server secret generated with `openssl rand -hex 32`. Keep it in server settings only. Retain the same key throughout the run and across restarts. |
| `DATA_DIR`, `PREDICT_RECEIPTS_FILE` | Writable persistent locations. Back up the receipt file and retain it across deploys. |
| `BUILD_SHA` | Leave unset on Render: the app reports `RENDER_GIT_COMMIT`, which wins even if `BUILD_SHA` is set. Set `BUILD_SHA` on Docker/other hosts, and on the machine running `npm run predict:submission` (to the commit Render deployed). |
| `PREDICT_REPO_URL` | Only for `npm run predict:submission`: the public repository. On GitHub the deployed commit must be pushed there. |
| `VITE_FEATURED_VAULTS` | Featured vault PDA for judges. The app also supports `/?vault=<PDA>#vaults`. |
| `VITE_FEATURED_MARKETS` | Optional featured PREDICT market PDA after launch. The vault links directly to its launched market. |
| `PUBLIC_URL` | Public HTTPS app origin. |
| `PREDICT_LIFECYCLE_FILE` | Optional path on the persistent disk for the verified proof pack. |
| `PREDICT_EVENTS_FILE` | `/var/data/events.json` (set in `render.yaml`). The event catalog; edits go live within 5 seconds. |

The pinned sponsor SDK is `@pm-amm/sdk@0.2.0`. Confirm the public `/api/predict/config` reports the expected Git commit and finalized scoring. Check `/api/predict/ready` separately for Devnet RPC identity, deployed executable program, and receipt readability.

Deploy with the supplied Render Blueprint or use `docker compose --env-file .env -f deploy/compose.yaml up -d --build`. For Docker, terminate HTTPS at your ingress and preserve the Compose volume. Keep the perps worker disabled. Use the public root URL for judges.

After deployment, open the public link on desktop and mobile. Start a test wallet, request faucet funds, choose the featured market, approve limits and perform one real 1 mUSDC swap. Check the Solscan receipt, the finalized scoreboard row and the public receipt URL after a process restart. Verify refusal above the cap and while paused. Keep the test wallet tab open through settlement.

## Run one featured market end to end

1. Choose a binary event with an outcome observable before judging. Record the deadline in UTC, outcome rules and public resolution source. Set `PREDICT_VAULT_QUESTION`, `PREDICT_VAULT_COMMIT_SEC`, `PREDICT_VAULT_TARGET_MUSDC`, `PREDICT_MARKET_DURATION_SEC` and the path to a funded test-only builder keypair. Use a separate wallet from normal users and keep the keypair outside the repo and web service.
2. Run `npm run predict:vault:create`. Record the vault PDA and signature. Share `/?vault=<vault-pda>#vaults` with participants and curate that PDA in the deployment. At least two participant wallets should fund the vault across both sides. Record their commitment signatures from the decision journals.
3. Set `PREDICT_VAULT_PDA` after commitments close and meet the target. Run `npm run predict:vault:launch`. Record the market PDA and launch signature. The launch payer covers rent. The vault view reads the launched market address and initial YES price from the SDK account.
4. Have participants trade both sides. Record at least three finalized buys from two or more wallets, covering YES and NO. Have one wallet sell part of its position before expiry and record that finalized sell separately; the evidence checker requires it. Record the finalized signatures from the public feed and track tester participation separately so developer wallets can be disclosed. A distinct key can belong to the same person.
5. After trading closes, set `PREDICT_RESOLVE_MARKET`, `PREDICT_RESOLVE_SIDE` and `PREDICT_RESOLUTION_EVIDENCE_URL`. Run `npm run predict:market:resolve` using the authority shown on the market account. Record the signature and have a verified trading wallet holding the winning token click **Claim winnings**. Committers and LPs click **Claim LP payout**, either on the market (featured markets stay listed after they close) or in the vault view. Record the signatures after finality. A vault LP allocation claim uses a separate PREDICT instruction.
6. Record a short demo from this release; `docs/PREDICT_V2_JUDGE_PITCH.md` has a 90-second script. Show the standings moving after a finalized trade, and the final standings after resolution. Include the featured vault URL and its finalized signatures in the submission.

A first Devnet run can use a 20 mUSDC funding target and a 10-minute commitment window. Two browser participants can commit 12 mUSDC to YES and 8 mUSDC to NO, opening YES at 60% if those are the only commitments. For organic participation, let each person choose their side and record the resulting split. Choose an event with a verifiable public result before judging. At launch, PREDICT requires more than five minutes before market expiry. Allow at least 30 minutes of trading for the hosted run.

## Generate the evidence

**Build the proof from the featured event only.** `predict-lifecycle-smoke-test.json` is the team's smoke test on a different vault (`8dfkGh…`) and is not submission evidence; the checker refuses it for the featured event.

1. **Save the resolution evidence when you resolve.** For the SOL event that's the Pyth SOL/USD reading at 00:00:00 UTC on 6 Dec: a screenshot showing the price and timestamp, uploaded somewhere public (not the Fuse domain), or a timestamped Pyth Hermes price-update link. Add it to the event as `resolutionEvidenceUrl`, check the file, and upload it; the event page then shows "Settled on: Resolution evidence ↗" after resolution.
2. Copy `docs/predict-lifecycle.example.json` outside the source tree and fill it from **the featured event's** vault (`Bo9ko8…`): its creation, commitments, launch, finalized buys and sell, resolution and claims, with the same evidence URL as the event page. `swaps` holds buys only (YES and NO, two or more wallets); `sell` holds one finalized Fuse sell on the same market, verified on its own. For the committer payout, replace `null` with an object containing `allocation`, `residuals`, and `claim` signatures from one of the supplied committing wallets. A participant’s journal records the signatures separately. Set `PREDICT_EVENT_SLUG` (the featured event; the checker requires its vault, market and evidence link to match the proof), `PREDICT_LIFECYCLE_INPUT`, `PREDICT_VIDEO_URL`, `PREDICT_REPO_URL` (the public repo; on GitHub the deployed commit must be pushed there), `PUBLIC_URL` and `BUILD_SHA` (the commit Render deployed). The checker uses the featured market's own stats, not arena totals, and writes its traction (finalized swaps, buys, sells, addresses, volume, estimated fees and DAO fees observed onchain, kept separate) into the proof pack. Run:

```bash
npm run predict:submission
```

The gate requires a public app reporting the same SHA, a reachable video URL, and verified transactions for vault creation, funding, launch, swaps, resolution and a positive claim. It cross-checks the deployed scoreboard receipts against finalized Devnet RPC data and validates the committer payout if supplied and writes `predict-proofs.json` only after the checks pass. Use `PREDICT_PROOFS_OUT` for a different destination. Upload the resulting file to `/var/data/predict-proofs.json` (the `PREDICT_LIFECYCLE_FILE` path) so it is public at `/api/predict/lifecycle` and the vault view shows its explorer links. Copy verified facts into `SUBMISSION_MANIFEST.json` for the submission. Attach the video and public evidence links.

The check measures distinct signed addresses and video URL availability. In `SUBMISSION_MANIFEST.json`, fill `featuredEvent`, `participants` (people counted once, separate from trading addresses, with team and test addresses listed apart), and the featured market's finalized swaps, volume and fees from the proof pack's `marketTraction`. Never cite the smoke test as traction. Export a backup of the receipt store and proof pack. Review tester independence, recording contents, settlement source and UX manually. The thresholds are local submission requirements. See the [PREDICT builder kit](https://predict-pm-amm.dev/hackathon.md).

## Perps lab (optional, not part of the submission)

The perps lab is not linked from the event app and should not appear in the demo or submission. Skip this section unless you want it running for your own testing.

1. **Region.** Deploy in Frankfurt (`render.yaml` sets it). Jupiter's Prediction API blocks US and South Korean IPs. Render can't change a service's region: if the existing service is in a US region, create a new one from `render.yaml` and copy the data disk first (it holds the PREDICT receipts and the perps run).
2. **Key.** Set `JUPITER_API_KEY` (keyless access is 0.5 requests per second).
3. **Pick the market.** Run `npm run markets:jupiter` and choose a SOL market that closes **after judging ends**, then set `JUPITER_MARKET_ID` and `JUPITER_EVENT_ID`. The current market closes Dec 7.
4. **Record the run.** Do one run (arm, target, fill, kill, close), then open `/perps/` once while live so the verifier passes and the run is recorded. From then on the page keeps showing that run, even if the market closes or the server restarts in setup mode.

## Run a hosted event

1. **Pick an organizer and a question anyone can check, closing before judging.** The submission is about independent organizers, so run it with one who isn't KULT: a race, match, tournament or live show whose result is published publicly. Write the exact rule and the official result source before the vault opens. A price threshold ("Will SOL close above $X at 00:00 UTC on <date>?", resolved from Pyth SOL/USD) is the fallback if no organizer is ready in time.
2. **Create the vault** from your own machine with the builder keypair (`npm run predict:vault:create`), never on the server. Copy `docs/events.example.json` to `events.json` and fill in the question, rule, result source, close time and the real `vaultPda`. Don't add `marketPda`: the page reads the launched market from the vault.
3. **Check and publish.** Run `npm run predict:events:check events.json`; one bad entry hides every event. Upload the file to `/var/data/events.json` (Render Shell), then open `/api/predict/event?slug=<slug>` to confirm. Edits go live within 5 seconds, no restart.
4. **Share `/?event=<slug>`** in the organizer's community chat while backing is open, and put the QR code from the page on the stream or venue screen. The arena's home page also shows a "Live event" chip that links to it.
5. **Launch.** When backing closes and the target is met, run `npm run predict:vault:launch`. Keep the event page open on a phone: it should show "Opening trading…" and then live trading without a reload. Film this for the demo.
6. **Resolve** from the stated source, and save the evidence (the outside source itself or a screenshot of it, never a Fuse page; the submission checker refuses links to the app's own domain), then let winners and LPs claim from the same page. Set `nextEventSlug` to carry players into the next round.

## Operator notes

- **Per-client rate limits.** When ingress is verified to strip caller-supplied client headers and write its own, configure `TRUST_PROXY=cloudflare` for a trusted Cloudflare ingress or `TRUST_PROXY=1` for a trusted reverse proxy. The shipped deployment leaves this unset and uses the socket address. Global limits apply even when the socket address is private. Defaults are 240 writes and 600 reads per minute per known client. A venue on one Wi-Fi shares an address.
- **Standings** (`/api/predict/standings?market=<pda>`) come from the same finalized, attested receipts as the scoreboard, cached for 3 seconds.

- The Fuse API creates an HMAC attestation for the wallet, market, blockhash, side, spend and minimum. It expires for new transactions after two minutes. A valid attestation proves Fuse API involvement, including callers using that API outside the browser. A signed transaction and the verifier establish the actual execution.
- The registry deduplicates finalized transactions and attestation IDs. Use one process per file. Existing v2.0.2 receipts stay on disk and are excluded from the v2.1.0 scoreboard. The read-only feed and per-signature endpoints survive reloads and restarts.
- Spending controls are scoped to the Fuse browser and selected market. The browser reserves budget once it creates a signed swap, so a lost broadcast reply cannot prompt an automatic repeat. The saved signature can be checked again without resending. Pausing stops new Fuse swaps. A broadcast transaction can still settle. Reservations may remain until the hour expires.
- The Devnet test wallet is saved in the participant's browser (localStorage), so they can close the tab and return to sell or claim. v2.0.x and v2.1.0 wallets carry over automatically. Test funds only. Builder credentials belong on the developer's machine only.
- Phantom, Solflare and Backpack can also sign. Tell participants to switch the wallet to **Devnet** first (Phantom: Settings → Developer settings → Testnet mode → Solana Devnet); on mainnet the wallet's preview simulates against the wrong cluster and shows warnings. Phantom may add Lighthouse guard instructions; the verifier allows them (v2.1.2). Before the recording, make one real buy and one real sell with each wallet you mention and confirm it reaches the scoreboard.
- Swaps reported before finality are queued on the server's disk and finalized in the background (`PREDICT_RECONCILE_MS`, default 10 s), so a trade counts even if the tab closed first.
- **SOL for fees.** The PREDICT faucet's SOL drip is optional and is skipped when its reserve is low or the IP hit its cap (`solSkipped`). After funding, Fuse checks the wallet holds ~0.012 SOL, tries one devnet airdrop, and otherwise tells the participant to paste their address into faucet.solana.com. At a live event where everyone shares one IP, ask the PREDICT team to switch the faucet to event mode (see their DEVNET.md) or pre-fund tester wallets with SOL.
- Sells go through the same attestation and verifier as buys (`action: 'sell'` is part of the signed intent, so a buy attestation cannot be reused for a sell). The scoreboard shows buys and sells; hover the trade count for the split.
- **LP exit.** Before resolution, *Withdraw all liquidity* burns the wallet's LP shares and redeems matched YES+NO pairs for mUSDC; a one-sided remainder stays in the wallet as a sellable position. After resolution, *Claim LP payout* (market panel, or the vault view for resolved markets) claims an unclaimed vault allocation, then `claimLpResiduals`, then `claimWinnings`. Each step's receipt is saved to the journal as it confirms. The exit re-reads chain state before every step, so if one step fails, clicking the same button resumes from where it stopped. These are not counted as trades.
- **Recheck after the wallet popup.** After the wallet signs and before broadcast, Fuse rechecks the active wallet, the signer, pause state, session expiry, remaining budget and market close. If anything changed, nothing is sent and the signed transaction expires unused. Sells skip the budget checks but still stop when the session is paused.
- Resolution uses the PREDICT market authority. Keep the release on Devnet and complete an actual hosted lifecycle run before submission.
