# Submission copy

Before submitting:
- Fill every bracketed value from the finalized proof pack (`npm run predict:submission`). Don't round up or estimate.
- Check the "Built during the hackathon" list against the repo's commit history and the hackathon's start date. Remove anything that existed before the start. Judges score only what was built during the hackathon.
- Submissions close **Tuesday 8 December, 4:00 pm ET** (1:00 am Wednesday 9 December, Dubai). Edits are allowed until then.

**Name:** Fuse

**Tagline:** A prediction market for your event, in one link.

**One-liner:** Fuse lets an independent event organizer run a live prediction market for their own event on Solana. The community funds the opening odds, spectators join from a QR code and trade YES or NO while it happens, and every trade, the result and every payout can be checked onchain.

## The user and the problem
Independent organizers (a racing league, an esports bracket, a community tournament, a creator's live show) want their audience engaged between the moments that matter. Today they have polls, which nobody remembers, or nothing. The big prediction venues only list events big enough for them to care about. Fuse gives the organizer a market for *their* event: one link, their rules, their result source, and standings their audience can climb.

## What it does
- **One link per event.** `/?event=<slug>` opens a mobile page with the live odds, the opening odds the community set, the exact resolution rule and the official result source, then three steps: free test funds, make your call, finalized receipt. The page shows a QR code for the stream or venue screen, and on a phone it offers "Open in Phantom" and "Open in Solflare".
- **The community sets the opening odds.** A PREDICT Commitment Vault collects YES and NO backing; at launch it becomes the pool's liquidity and sets the opening price. The event page switches from backing to live trading by itself, in the same tab, the moment the vault launches.
- **Spectators trade while it happens.** Buy YES or NO, sell back before the close, with a one-hour budget and per-trade cap the player sets. PREDICT enforces the minimum received onchain.
- **The event's public record.** The event page shows its own market's traders, trades, volume and swap fees, with the latest finalized trades linked to Solana transactions. Standings rank who called it best.
- **Settle in the open.** The organizer resolves from the published source; winners claim and backers claim their pool share from the same page. A "Next event" link carries players into the next round.

## Built during the hackathon
[Check every line against the commit history before submitting.]
- The hosted event page: QR join, phase-aware steps, mobile layout, live event chip on the home page.
- Launch-to-live in the same tab, with retries when the RPC lags; tested in a browser against a staged launch.
- The event's on-chain record: market-scoped stats API and record panel with linked receipts.
- Open-in-wallet links for Phantom and Solflare.
- The organizer event catalog with strict validation and `npm run predict:events:check`.
- Standalone Fuse release, submission checker and deployment.
- [The live event: name, host, dates, link.]

Built before the hackathon and extended this week: the PREDICT trading flow, Commitment Vault backing, attested receipts, standings and the lifecycle simulator.

## Traction
[Fill from the proof pack for the event market only. Label team and tester wallets separately.]
- Event: [name], hosted by [organizer], [date].
- Vault: [mUSDC] backed by [N] addresses; YES opened at [X%].
- Market: [N] finalized trades ([N] buys, [N] sells) from [N] trading addresses; [mUSDC] volume; [mUSDC] swap fees on the pm-AMM.
- Settlement: resolved [YES/NO] from [source]; [N] winner claims, [N] backer payouts.
- Returning players: [N] of [N] traders came back for [next event], if run.

## Why the pm-AMM
A binary outcome token pays 0 or 1 at expiry, so its risk changes as the deadline nears. An **order book** needs a market maker quoting every small event, and nobody will for a community race. **LMSR** needs a subsidy fixed up front and its loss doesn't adapt to time left. A **constant-product AMM** prices a token ratio, not a probability, and gets drained by informed traders near the deadline. **Parimutuel** pools hide the price until entries close, so there's nothing to trade during the event. PREDICT's pm-AMM quotes a probability from the first second and scales liquidity with √(time left), so backers' losses arrive evenly instead of all at the end. Commitment Vaults let the community supply that opening liquidity before the market exists, which is exactly what a small event needs.

## Why Solana
A spectator joins from a QR code in seconds. Each trade costs a fraction of a cent and is final in about a second, so odds can move while the race is still running. The result, every trade and every payout are public transactions, so the audience doesn't have to trust the organizer's spreadsheet.

## Why it's credible
- Only **finalized** swaps carrying a **server-signed Fuse attestation** count. The attestation binds wallet, market, blockhash, side, action, amount and minimum; the verifier then checks the exact token movements onchain.
- The full lifecycle is simulated against the real PREDICT program running in the Solana runtime (`tools/lifecycle-sim`, 37 checks): vault → launch → attested buys and sells → LP exit → resolution → claims → standings that match each wallet's onchain mUSDC change.

## Business model (a hypothesis we're testing)
An independent organizer pays for one event package: the branded event page, the market set up and resolved against their published rule, and a participation report afterwards. The first test is one paid event; the number that decides it is how many spectators come back for event two. The PREDICT creator fee (half of the 2% swap fee) is upside on volume.

## Open-source components
- PREDICT pm-AMM program and `@pm-amm/sdk` 0.2.0 (the program's source is vendored in `tools/lifecycle-sim/pm-amm` for the simulation only).
- Solana web3.js, SPL Token, `solana-program-test` (simulation), Vite, `qrcode`.
- The repo also contains an experimental perps lab (`/perps/`) that is not part of this submission.

## Links
- Event: https://fuse-rho.vercel.app/?event=sol-above-62-monday
- App: https://fuse-rho.vercel.app
- Video (2:00): https://drive.google.com/file/d/1RUINPeOgomrgGy9Td1v7wyafq7N9qsO1/view
- Repo: https://github.com/RonitSDE/Fuse
- Proof pack: https://fuse-rho.vercel.app/api/predict/lifecycle (pending verified receipts)

Devnet only. mUSDC is a test token with no monetary value.
