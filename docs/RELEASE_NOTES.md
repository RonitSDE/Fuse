# Fuse v2.5.6: `verify` loads the PREDICT SDK from where it is installed

- **Fix:** `npm run predict:event -- verify` imported `@pm-amm/sdk` from the repo root, but the SDK is installed only under `apps/predict`, so the command failed with "Cannot find package". It now loads the SDK through `apps/predict`, the same way `predict:submission` does, and uses the SDK's read-only client (no throwaway wallet).
- **New end-to-end test:** a local RPC serves a real, SDK-encoded commitment-vault account. `verify` must accept the matching strike (and report what has been backed) and reject a different one. The test fails on v2.5.5 with the original error and passes now.

Verified here: 262 tests pass; app check and build pass. The simulation is unaffected (37/37 on v2.5.4).

---

# Fuse v2.5.5: read the vault back before sharing

Features frozen. Two changes for step 2 of the plan (publish a verified market).

- **`npm run predict:event -- verify <strike> <vaultPda>`** reads the new vault back from devnet (read-only, no keypair) and checks it against the catalog entry. The checks: the onchain question equals the event title; backing closes Mon 12:00 and trading closes 20:55 Dubai (within 2 minutes); the target is 20 mUSDC; collateral is PREDICT mUSDC; and the event's vault, close time and candle rule match. It prints how much has been backed so far. Run it after `publish`, before sharing the link.
- **The catalog-dependent test is fixed.** The publish test now uses a fixed fixture instead of the live `events.devnet.json`, so publishing the real event at any strike can't break `npm run check`. Verified by publishing a strike-70 event into the live catalog and rerunning: 261/261.

Tonight's order is unchanged from v2.5.4, with one added step after `publish`:

```
npm run predict:event -- plan <strike>      # run the 4 export lines, then:
npm run predict:vault:create                 # copy the vault address
npm run predict:event -- publish <strike> <vault>
npm run predict:event -- verify <strike> <vault>   # must print OK before you share
npm run check
```

Verified here: 261 tests pass; app check and build pass. The lifecycle simulation is unaffected by these changes (37/37 on v2.5.4). `verify` reads devnet, which is not reachable from the build machine, so its devnet read is covered by tests on a stand-in account, not run live.

---

# Fuse v2.5.4: the featured event, done right

Features stay frozen. This release fixes the event and gives the team one safe way to create the next one.

## The $60 rewrite is reverted
The previous build changed the existing "SOL above $200" event (vault `Bo9ko8…`) to "$60" by replacing the text everywhere, including the event page, the example, the tests and the simulator. That rewrote a market's rule after it was created: with SOL near $68 it flips the result from NO to YES, and the page would no longer match what the vault was created as. v2.5.4 restores the wording that event was published with. It stays in the catalog as a closed record, not the featured event. **A market's question is never edited after creation; create a new vault instead.**

If the vault's onchain name says something other than $200, use the onchain name: the page must match the chain.

## New: one command per step for the featured event
The PREDICT program fixes both close times when the vault is created (`commit_end = creation + commit window`, `market_end = commit_end + market duration`). Getting that right by hand at midnight is error-prone, so:

- `npm run predict:event -- plan <strike>` prints the exact environment for `predict:vault:create`: the question (the same text becomes the onchain vault name and the event title, within the 64-byte limit), the 20 mUSDC target, and the close times **Mon 7 Dec 12:00 Dubai** (backing) and **20:55 Dubai** (trading).
- `predict:vault:create` now accepts `PREDICT_VAULT_COMMIT_END` and `PREDICT_MARKET_END` as timestamps and computes the durations right before sending, so the vault lands on the schedule.
- `npm run predict:event -- publish <strike> <vaultPda>` writes the event (Binance SOL/USDT 1-minute candle ending at 17:00 UTC, YES strictly above the strike, trading closes 16:55 UTC) to the top of `events.devnet.json`, points `SUBMISSION_MANIFEST.json` at it, and validates the catalog.

## Tonight, in order (Dubai time)
1. Read the live Binance SOL/USDT price and round it: that's the strike.
2. `npm run predict:event -- plan <strike>`, run the four `export` lines it prints, then `npm run predict:vault:create`. Copy the vault address.
3. `npm run predict:event -- publish <strike> <vault>`, commit, deploy, upload `events.devnet.json` to `/var/data/events.json`.
4. Open `/?event=sol-above-<strike>-monday` on a fresh phone: get test funds, back a side. Then share the link.
5. **Mon 12:00:** backing closes; `npm run predict:vault:launch` (target must be met; top up from labelled team wallets if short). Film the page switching to live.
6. **Mon 20:55:** trading closes. **21:00:** screenshot the 17:00 UTC candle, host it off the Fuse domain, add it as `resolutionEvidenceUrl`, resolve, record a winner claim and a backer payout.
7. **Mon night:** video, `npm run predict:submission` with `PREDICT_EVENT_SLUG=sol-above-<strike>-monday`, submit. Hard deadline Wed 9 Dec 1:00 am.

The plan command refuses to run once the backing close is less than a minute away. If it's missed, change the times in `src/predict/featured-event.mjs`, never an existing event.

## Also checked
- The `ui.js` split into 15 modules from the previous build passes the same-tab launch rehearsal (backing → launching → opening → live, recovering from two failed market reads).
- 260 tests pass (7 new); app check and build pass; lifecycle simulation 37/37.

---

# Fuse v2.5.3: the proof must be the featured event's

Product features are frozen from here. This release only tightens the submission evidence.

## Same-event check in `npm run predict:submission`
- New required `PREDICT_EVENT_SLUG`. The checker loads that event from the deployed app and refuses the proof unless the proof's vault is the event's vault (and its market, if the catalog names one). The existing onchain check then confirms that vault launched that market, so a valid smoke-test proof can't be attached to a different event.
- The event page must publish the resolution evidence, and the proof must use the same link. The proof pack records the event (slug, title, vault, evidence) and its public event URL.

## Resolution evidence on the event page
- Events accept an optional `resolutionEvidenceUrl` (https only). After resolution the event page shows "Settled on: Resolution evidence ↗" next to the official result source.
- For the SOL event: save the Pyth SOL/USD reading at 00:00:00 UTC on 6 December (a timestamped screenshot hosted off the Fuse domain, or a timestamped Pyth price-update link), add it to the event, then build the proof.

## Smoke test separated from submission evidence
- `predict-lifecycle-input.json` is renamed `predict-lifecycle-smoke-test.json` and labelled as the team's run on vault `8dfkGh…`. The checker refuses it for the featured event.

## Numbers that agree
- `docs/LIFECYCLE_SIMULATION.md` was still the v2.3.0 log, and an earlier text replacement had left it reading "36/37" next to a manifest saying 36. It is re-recorded from a fresh v2.5.3 run (37/37), the manifest says 37/37, and a test now fails if they disagree. The release table lists only what was verified for this version.
- `SUBMISSION_MANIFEST.json` gains `featuredEvent`, `participants` (people, trading addresses and team/test addresses kept apart) and `smokeTest` (labelled as not traction).

## Verified here
- 253 tests pass; app check and build pass; lifecycle simulation 37/37. Live devnet still unverified from here.

---

# Fuse v2.5.2: evidence and identity fixes on the deployed build

Based on the current repo (includes the dev's clearer trade-blocker messages in `ui.js`).

## Resolution evidence must be the outside source
- `npm run predict:submission` now refuses a `resolutionEvidenceUrl` that points at the app's own domain (or a subdomain of it). The evidence must be the source the market resolved from: the Pyth price reading, an official results page, or a screenshot of either.
- **Action:** the smoke-test input (now `predict-lifecycle-smoke-test.json`) still links `kult-fuse.onrender.com/?market=4h6h…`, so the checker will stop on it until that link is replaced with the real evidence for that market's resolution.

## The live event
- `events.devnet.json`: host is now "Fuse" (no `kult-fuse` host link), and the hand-entered `marketPda` is removed. The page reads the launched market from vault `Bo9k…`, so it can't show a different market by mistake. The rule now says the evidence link will be a screenshot of the Pyth price at 00:00:00 UTC.
- **Action:** copy it to `/var/data/events.json` (after `npm run predict:events:check events.devnet.json`).

## Identity
- `render.yaml` keeps the service name `kult-fuse` on purpose, with a comment explaining why. Render matches blueprint services by name, so renaming would create a new service without the existing disk of receipts and events. For a standalone address, add a custom domain for Fuse in Render and use it as `PUBLIC_URL`.

## Housekeeping
- `SOURCE_MANIFEST.sha256` regenerated for this tree; `contracts/fuse-anchor/target/` (a build artifact, already in `.gitignore`) is not included.

## Verified here
- 248 tests pass (3 new); app check and build pass; lifecycle simulation 37/37.
- Live devnet transactions and the deployed site were not verified from here (the site blocks automated fetching and devnet isn't reachable from the build machine). The proof is the dev's `npm run predict:submission` output.

---

# Fuse v2.5.1: submission safeguards

## The proof pack uses the featured market's own numbers
- `npm run predict:submission` now reads `/api/predict/stats?market=<featured market>` instead of arena-wide totals, so other markets' trades can't satisfy the checks. It refuses stats that aren't scoped to the featured market.
- The proof pack gains `marketTraction`: finalized swaps, buys, sells, trading and repeat addresses, volume, and swap fees reported two ways that are never merged: `estimatedMUsdc` (from each attested swap) and `observedDaoMUsdc` with its transaction count (DAO fee transfers actually seen onchain; `null` when none). Arena totals are kept separately as context only.
- The lifecycle simulation checks this against the real program: 5 finalized swaps on the featured market, 1.39 mUSDC estimated fees and 0.70 mUSDC DAO fees observed in 5 transactions, about half the estimate, consistent with the 50/50 fee split. 37/37 checks.

## The public repo is checked
- `PREDICT_REPO_URL` is required (the PREDICT bounty requires a public repo). The checker loads it without sign-in and, on GitHub, confirms the deployed commit is public in that repo. The repo and commit URLs go into the proof pack.

## The deployed commit comes from Render
- `RENDER_GIT_COMMIT` now wins over a hand-set `BUILD_SHA` in `/api/predict/config`, the perps health check and the perps preflight, so a stale `BUILD_SHA` can't make the server report a build that isn't running. `BUILD_SHA` remains the fallback on Docker and other hosts.

## Verified here
- 245 tests pass (5 new); app check and build pass; lifecycle simulation 37/37.

---

# Fuse v2.5.0: one wedge, public record, phone-first join

Built for the updated hackathon rules: judges score what was built during the hackathon, ask "could this be a real product people will use?", and the PREDICT bounty weighs on-chain traction most. No on-chain protocol strings changed.

## Product
- **The event's on-chain record.** The event page shows its own market's traders, trades (buys and sells), volume and estimated swap fees, plus the latest three finalized trades, each linked to its Solana transaction and a link to the market on Solscan. Served by `GET /api/predict/stats?market=<pda>` (finalized, Fuse-attested trades on that market only; 3 s cache; rejects a malformed address).
- **Open in Phantom / Open in Solflare.** On a phone that isn't already inside a wallet's browser, the funding step offers both wallets' documented browse links, so a spectator who scanned the QR with their camera lands in their wallet with the event open. Only https pages are handed over.
- **One wedge.** The Perps Lab link is removed from the app's navigation; `/perps/` still works for testing but is out of the pitch, demo and submission.

## Organizer tooling
- `npm run predict:events:check [file]` validates an events file before it goes live and names a leftover example placeholder. One bad entry hides every event, so this runs before publishing.
- `docs/events.example.json` no longer carries a `marketPda` placeholder (the page reads the launched market from the vault).
- `render.yaml` sets `PREDICT_EVENTS_FILE=/var/data/events.json` on the persistent disk, and `BUILD_TAG` is current.

## Submission package
- README, submission copy and demo script rewritten around one wedge: a prediction market for an independent organizer's event, in one link.
- Submission copy adds: the user and problem, a "Built during the hackathon" list to check against commit history, a traction block to fill from the proof pack, LMSR in the pm-AMM comparison, why Solana in terms of the event, and the open-source components.
- Handoff carries the deadline (Tue 8 Dec, 4:00 pm ET = 1:00 am Wed 9 Dec Dubai), a day-by-day plan, `BUILD_SHA` guidance for Render, and the event steps in the right order (check → publish → share → launch → resolve).

## Verified here
- 240 tests pass (6 new).
- App check and build pass; the built homepage passes the submission checker's marker test.
- Lifecycle simulation 36/36.
- In a phone-sized browser against a staged event: the page goes from backing to live in the same tab, and the record panel fills from the market-scoped stats.

---

# Fuse v2.4.1: review fixes

Fixes from the standalone-Fuse review. No on-chain protocol strings changed.

## Event page opens trading in the same tab
- **The bug:** a vault-only event page stayed on "Loading" after the vault launched; only a reload showed "Live". The page waited up to 30 s to notice the launch, made one attempt to load the new market, and gave up for good if that read failed or the app was busy.
- **The fix:** the page re-reads the vault every 5 s around the launch, then reads the launched market straight from chain and retries with backoff (2, 4, 8, 15 s) until it gets it. The page never switches markets under a trade that's in progress. Between launch and live it shows "Opening trading…" instead of "Loading".
- **It also no longer sits on "Loading" for its first 30 s.** The event panel now redraws as soon as the vaults arrive.
- **Rehearsed in a browser** with a stand-in chain client that launches the vault mid-session and fails the first two reads of the new market. v2.4.1 went from backing open → launching → opening → live in the same tab, about 8 s after the launch. v2.4.0 stayed on "Loading" for the whole 75 s run.
- The phase logic and retry now live in `apps/predict/src/event-phase.js`, with unit tests.

## Submission checker
- `npm run predict:submission` required the text `KULT` in the homepage, so a correctly deployed Fuse build failed it. It now checks a stable `<meta name="fuse-app" content="predict-arena">` marker plus the "Market lifecycle" section; the build SHA check is unchanged. A test reads the real homepage source and checks it carries the marker and no longer says KULT.

## Standalone identity
- Render service, npm packages, the health endpoint's `service` field, the server log line, the verifier header and the user-facing proof error now say Fuse.
- Kept on purpose, because existing proofs and user data depend on them: the memo and attestation prefixes, proof schema names, the Anchor program and IDL name (`kult_fuse`), and browser storage keys (renaming them would lose players' saved wallets and receipts).
- **Before the evidence run:** give Fuse its own public repo, Render service and domain. Changing the Render service name doesn't change an existing `onrender.com` URL, so set `PUBLIC_URL` to whatever the final address is.

## Submission copy
- The business model is now labelled as a hypothesis under test. The first commercial test is one paid event package for an independent organizer; the number to watch is how many spectators return for event two.

## Verified here
- 234 tests pass, 7 of them new.
- App check and build pass; the built homepage carries the marker and passes the checker's homepage test.
- Lifecycle simulation 36/36.

---

# Fuse v2.4.0: hosted events

Built on the developer's v2.3.0 (all of it kept).

## Hosted event page
- `/?event=<slug>` opens a mobile-first page for one featured market. It shows the question; who's hosting; the live YES odds; the opening odds and community backing from the vault; a countdown; the exact resolution rule and official result link; a QR code with copy or share link; and the top five of the standings.
- **Three steps, each marked done as it happens:** get free test funds → make your call → finalized receipt (with a Solscan link). They drive the existing vault, trade and claim flows, so every safeguard still applies.
- **The page follows the market through each phase:** backing open → launching → live → closed → resolved. After resolution, "Claim winnings" is one tap. A next-event link carries players into the following round.
- **Configured in `events.json`,** validated on load: https-only links, real addresses, exact rule required, no duplicate slugs. Changes go live within 5 seconds. A broken file serves no events rather than a broken page. The home page shows a "Live event" chip when one is open.

## Brand
- The product is now **Fuse**, independent of KULT. On-chain protocol strings are unchanged (the `KULT-FUSE SIMULATED FILL` memo, the `kult-fuse:predict` attestation prefix, the proof schema name), so every existing receipt and the recorded perps run still verify.

## Polish from the v2.3.0 review
- **Hero:** the main button is "Trade a live market" again, with "Back a community vault" next to it.
- **Vault buttons:** "Back YES" / "Back NO" instead of "Commit YES-side LP".
- **Unranked players:** your own rank panel now says why you're unranked, instead of showing a dash.
- **Test guards:** the symlink guard test is restored. A flaky registry test was fixed: it assumed which of two concurrent reports of one swap wins. The product was always correct (exactly one records, the other sees it already recorded); the assertion now checks that, whatever the order.

## Verified here
- 227 tests pass, 5 of them new.
- App check and build pass.
- Lifecycle simulation 36/36.
- Desktop and mobile screenshots of the event page.

---

# KULT Fuse v2.3.0 — PREDICT Devnet release candidate

- The vault view follows a community market from funding to opening price, trading and settlement, with test wallet funding at the point of commitment and links to both kinds of payout.
- The production evidence rules are used by the native simulation and the submission CLI. The optional committer proof checks the allocation, residuals and winning-token claim.
- Wallets with sales outside their recorded Fuse positions are unranked. Verified swap totals remain available.
- Each configured Arena RPC must identify as Solana Devnet before receiving application RPC calls. Deployments can set separate server and browser fallbacks. Ingress header trust is opt-in.
- The package includes the pinned PREDICT Rust source and locked simulator dependencies. The public PREDICT Devnet lifecycle and participant activity are pending deployment.

---

# KULT Fuse v2.2.2: Jupiter-ready perps lab

## Jupiter signal, deployment-safe
- **Render region.** `render.yaml` pins `region: frankfurt`. Jupiter's Prediction API blocks US and South Korean IPs, and Render defaults to a US region, so on a US region the perps lab would sit in setup mode with no signal. Render can't move an existing service, so recreate it if it's already in a US region (see the handoff).
- **Source label.** The perps page names the real source: "Jupiter Prediction Markets · Polymarket market, settles on Solana". It no longer implies a native Solana market.

## The verified run outlives the market
- **The run is recorded.** The last perps run that passes the verifier against Solana devnet is written to the data disk (`verified-run.json`), once per run.
- **Setup mode shows it.** If the runtime drops to setup mode, the page shows that recorded run: market, onchain proof links, receipts, the replay and the recorded verifier result. Setup mode happens when the Jupiter market closes (the dev's market closes Dec 7, during judging), on a restart, or on a missing key. Everything is labelled "Recorded run", and `/api/verify` says when the run was verified.
- **Nothing recorded, nothing shown.** With no recorded run, setup mode shows no proof rather than inventing any.

## Perps page, one product with the arena
- **Look.** Same dark palette, lime accent and KULT/FUSE header as the arena, with navigation back to Arena and Standings.
- **Copy.** "The odds move. The perp follows, within limits." The hero card explains what's checkable onchain and states the limits: simulated devnet fills, and the worker's key.
- **Source card.** The empty "Kalshi reference" card is replaced by where the price comes from: provider, settlement and close date.
- **No developer instructions for visitors.** They no longer see env-var names or setup steps; the setup checklist appears only for a signed-in operator.

## Verified here
- 220 tests pass, including 3 new ones for the recorded run.
- App check and build pass.
- Lifecycle simulation 32/32.
- Desktop and mobile screenshots of the perps page in the recorded-run state.

---

# KULT Fuse v2.2.1: arena + perps, merged

Earlier release notes are in `docs/archive/`.

v2.2.1 is v2.2.0 plus the developer's devnet build (which was based on v2.1.4), merged three-way so neither side's work is lost.

## From the developer's devnet run
- **Verifier fix (critical).** On devnet, `getParsedTransaction` returns program ids as PublicKey objects. The verifier compared them as strings, so every real swap would have been rejected. Fixed, with a test.
- **RPC fallback** for the server and the browser (`PREDICT_DEVNET_RPC_FALLBACK`, `VITE_DEVNET_RPC_FALLBACK`). On an error, timeout, 429 or 5xx it replays the request on the next URL, and mainnet URLs are refused.
- **UI fixes.** A `?market=` link opens resolved markets, and positions refresh after an LP deposit or a claim.
- **Perps lab, act two.** A Jupiter Prediction Markets probability drives a SOL-PERP mandate through the Fuse program. Verified devnet run: 10 transactions, verifier 11/11. Fills are simulated on devnet because Velocity's devnet oracle is frozen. They are priced at Velocity's mainnet oracle, written as memos labelled `KULT-FUSE SIMULATED FILL`, and refused off devnet. Kalshi and Pyth Lazer adapters are included.

## Merge fixes
- **Simulation transaction shape.** The simulation now hands the verifier transactions exactly as `getParsedTransaction` returns them, with PublicKey objects. With the old bug put back, the simulation fails the same way devnet did, so this class of bug can't slip through again. Result: 32/32.
- **`render.yaml` set `EVENT_SOURCE` twice** (`dflow` and `jupiter`). It now sets `jupiter` only, matching the verified run. `PERP_ADAPTER=sim` is set for devnet; Velocity on devnet rejects every order.
- **Stale v1.6.0 perps handoff files at the repo root** contradicted the README (for example, "The Drift wallet can bypass Fuse"). They're moved to `docs/archive/`.
- **README.** The perps section is now framed as act two, and it states the loosened quote gates (15% spread, $5 depth) plainly.

## Verified here
- 217 tests pass.
- App check and build pass.
- Lifecycle simulation 32/32 against the real PREDICT program.

## Not verified here
- Devnet. Your developer's run covers the perps lab. Run the PREDICT checklist in `docs/PREDICT_V2_WINNING_HANDOFF.md` on devnet with this exact build.

---

# v2.2.0: the arena release

## Standings: who called it best
- Each market now has live standings, ranking wallets by result: mUSDC from sells, minus mUSDC spent on buys, plus what their tokens are worth. Open markets use the live YES price; resolved markets value each winning token at 1 mUSDC. Ties go to the earlier trader.
- Built only from finalized, Fuse-attested receipts (`/api/predict/standings?market=`). Liquidity deposits and claims don't count, and nor do trades Fuse didn't attest.
- Your row is highlighted, with your rank in a panel. Standings refresh when your trade finalizes and every 30 seconds.
- In the simulation against the real program, every wallet's standings result matched its actual on-chain mUSDC change to the micro-unit.

## Closed markets stay reachable
- Featured markets stay listed after they close or resolve, labelled "Closed, awaiting result" or "Resolved, YES won". Players can see final standings and claim from the market itself, as well as from the vault view. A `?market=` link also opens a closed market.

## Tested against the real PREDICT program
- `tools/lifecycle-sim` (`npm run sim`) runs PREDICT natively inside the Solana runtime and drives the whole flow through Fuse's own client and server code. 32/32 checks pass; see `docs/LIFECYCLE_SIMULATION.md`.
- What it found and fixed:
  - **Quotes overstated fills by about 1 ppm.** Float maths vs the program's fixed point. Buy and sell quotes are now shaded 5 ppm so the amount shown never exceeds the fill. They stay within 10 ppm of it.
  - **A second Claim LP payout click asked for a signature that would fail** (`NoResidualsToClaim`). The planner now computes pending residuals from the accounts, exactly as the program does, and skips the claim when nothing is owed.
- Confirmed on the real program:
  - the attestation, replay and over-spend refusals;
  - `SlippageExceeded` when a fill falls below the signed minimum;
  - LP exit resume after a failed redemption;
  - vault-creator resolution, and the committer payout sequence.

## Security
- **Headers.** CSP now also sets `object-src 'none'`, `base-uri 'none'`, `form-action 'self'` and `frame-ancestors 'none'`. Added HSTS, Permissions-Policy, COOP (`same-origin-allow-popups`, so wallet popups still work) and CORP.
- **Per-client rate limits** under the global ones (240 writes and 600 reads per minute by default). `TRUST_PROXY=cloudflare` for Render, where Cloudflare's `True-Client-IP` can't be spoofed and Render's proxy only appends to `X-Forwarded-For`. `TRUST_PROXY=1` for your own proxy. Unset means the socket address; a private socket address turns per-client limits off rather than putting everyone in one bucket.
- **Standings endpoint.** Validated before any RPC work, and cached for 3 seconds.
- **Error messages.** Unexpected errors on the legacy operator API no longer echo internal error text.
- **Dependencies.** Applied the non-breaking dependency fixes. The remaining `npm audit` items are transitive Solana dependencies (bigint-buffer, toml, jayson, uuid via web3.js, spl-token and Anchor). None is reachable with untrusted input in Fuse.

## Experience and copy
- **Hero:** "Make the call. Climb the ranks. Prove it onchain." Primary action: trade a live market. Secondary: see who's leading. The standings section sits right under the activity strip.
- **Copy:** the activity-feed and liquidity sections rewritten in plain language.
- **Mobile:** the standings collapse to rank, trader, result and return.
- **Docs:** old release notes moved to `docs/archive/` and perps-lab docs to `docs/perps-lab/`. New `docs/SUBMISSION_COPY.md` and a 3-minute demo script in `docs/PREDICT_V2_JUDGE_PITCH.md`.

## Verified here
- 180 tests pass.
- App check and build pass.
- The lifecycle simulation passes 32/32.
- Desktop and mobile screenshots of the new sections.

## Not verified here
- Devnet itself. This sandbox can't reach it, so run the handoff checklist on devnet before recording, with each wallet you'll show.
