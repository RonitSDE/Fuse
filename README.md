# Fuse: a prediction market for your event, in one link

An independent organizer gives their audience one link or QR code. Spectators get free test funds, back YES or NO while the event happens, and can check the result and every payout on Solana. The community funds the opening odds through a PREDICT Commitment Vault, and the page switches to live trading by itself when the market launches.

Built on the [$PREDICT pm-AMM](https://predict-pm-amm.dev/) on Solana devnet. All collateral is test mUSDC.

**v2.5.3 devnet release candidate.** 13 finalized devnet transactions from a team test wallet are listed in [transactions.md](transactions.md). Deployment checklist: [docs/PREDICT_V2_WINNING_HANDOFF.md](docs/PREDICT_V2_WINNING_HANDOFF.md). Submission copy: [docs/SUBMISSION_COPY.md](docs/SUBMISSION_COPY.md).

## What's real and what's demo data

| | |
|---|---|
| **Real** | Markets, YES/NO prices, trades, liquidity and claims are live onchain on Solana devnet through the PREDICT program. Every receipt links to a real transaction. |
| **Test money** | Collateral is **mUSDC**, a mock devnet USDC from a faucet. It has no real value. Mainnet is blocked in the app. |
| **Demo questions** | The Fuse team creates the questions (for example "Will SOL close above $62 on Binance at 17:00 UTC on 7 Dec?") for testing. The shown markets are a curated list (`VITE_FEATURED_MARKETS`), and event pages come from [events.devnet.json](events.devnet.json). |
| **Prices in questions** | A price in a question, like **$62**, is the **fixed target** chosen when the market was created, and it never changes afterwards. It is not SOL's current price. The live market price is the **YES/NO odds**, which move with every trade. |
| **Resolution** | The market creator posts the result by hand, with evidence from the named source (for example the Binance SOL/USDT candle named in the rule). No oracle settles it automatically yet. |

## Try it in two minutes

Open the event link on a phone or desktop. Everything is devnet test money.

| Step | What to do | What you should see |
|---|---|---|
| 1 | Open `/?event=<slug>` | The question, the exact resolution rule, the result source, the close time and the live odds |
| 2 | Tap **Get test funds** | A test wallet saved in your browser, funded with devnet mUSDC |
| 3 | Pick YES or NO and an amount | A quote with the fee and the minimum you will receive |
| 4 | Approve | A finalized receipt linked to its Solana transaction |
| 5 | Try a trade over your limit or balance | The button says why ("Not enough mUSDC", "Over the trade limit") and nothing is sent |
| 6 | Sell, or wait for the close | Standings update; after resolution, **Claim** pays winning tokens 1 mUSDC each |

## Receipts

All links go to finalized devnet transactions from one team test wallet (see [transactions.md](transactions.md)). This is a team test, not outside traction.

| Claim | Evidence |
|---|---|
| A vault received commitments | [#9](https://solscan.io/tx/MSNTmcLsUTt7js29bJFN2pipkCcSRvevLbfBGuK2HG28Nx81dtRvXUZtdnyV7qUqDG8mgjpgN5UgZVDvoZdEFDG?cluster=devnet), [#10](https://solscan.io/tx/DPkB9L72aWuzrugquWxo5adFiBtBqBuGEHzWrMqA9C1vDu8EJy1jtwxmH9Jv7LqRkXs4RQD6BqzWpWLriroZ521?cluster=devnet) |
| Traders bought YES and NO, and sold | [Buy YES](https://solscan.io/tx/4jky6cvbsCWkuNJLjk3P9T35LhMMSF9H3sYEzGGScAMucnVBLzoKcAyeVWBp4eo68mxyhXhuWvK8h4rPqzLSaPzm?cluster=devnet), [Sell YES](https://solscan.io/tx/DAVQLcsq8cUcsXyfhoBJjUfzauivnHJZ5TR7DupJt6nj8CfBHAjc7jWXaYrNGAPVRFgGNY6L6rBogAnoiTB7b1i?cluster=devnet), [Buy NO](https://solscan.io/tx/2X7MY2cz9XWw9hDbfFjCHiKW5jD2J85LqS5ozq1wqYKxUaTp7j13NaCSPYF2hLbKGYymgXCx14UYmNX1TyLTXm3x?cluster=devnet) (6 swaps in all) |
| Liquidity added and withdrawn | [Add](https://solscan.io/tx/5RvrFnhk5RVdPLk4KEV2R6en94KWj8zbfKagNQnw7iuLwXALviR1Uxnecf5BxLDxX9y5z12BKj8dbX6jnu5uXa7Y?cluster=devnet), [Withdraw](https://solscan.io/tx/374K8gTEK1SJ8J8qHvfA9mAHPH1XnVfsmJt3BUcX9Dmog9s7E5e1mR1Bwg4F9xuDCRiYwPYtWWvXTDjNZRdAcwuZ?cluster=devnet) |
| The market resolved and winners claimed | Not run yet |

| Program | Devnet address |
|---|---|
| PREDICT pm-AMM | [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| Fuse (perps lab only) | [`C43aRCCQyAw28vCZ4GRTr8yPt7dTc8CbiY26VdZRRcEv`](https://solscan.io/account/C43aRCCQyAw28vCZ4GRTr8yPt7dTc8CbiY26VdZRRcEv?cluster=devnet) |

## The event page

The organizer adds the event to the catalog (question, exact resolution rule, official result source, close time and its PREDICT vault), checks it with `npm run predict:events:check`, and shares `/?event=<slug>` or the QR code the page shows. A spectator on a phone sees the live odds, the opening odds the community set, the rule and the result source, then goes **get free test funds → make a call → see the finalized receipt**. On a phone without a wallet app's browser, the page offers "Open in Phantom" and "Open in Solflare".

- **Backing → launch → live, in one tab.** The page re-reads the vault every 5 s around the launch, loads the new market straight from chain with retries, and switches to trading without a reload.
- **The event's on-chain record.** Traders, trades, volume and swap fees for this market only, with the latest finalized trades linked to their Solana transactions.
- **Standings and settlement.** Leaders update as trades finalize; after the close the page switches to results and claims. A **Next event** link carries players into the following round, and how many come back is the metric that matters.

## How it works

```mermaid
sequenceDiagram
    participant C as Committers
    participant V as PREDICT vault
    participant S as Spectator (phone)
    participant F as Fuse server
    participant M as PREDICT market
    C->>V: commit mUSDC (become LPs)
    V->>M: launch at the committed price
    S->>F: trade intent (wallet, market, side, amount, min out)
    F-->>S: short-lived HMAC attestation
    S->>M: signed swap + attestation memo
    F->>M: read the finalized transaction
    F-->>S: receipt counts toward standings
    M->>S: claim after the creator resolves
```

1. **Fund.** Participants commit mUSDC to a PREDICT Commitment Vault. Committers become the market's liquidity providers; a commitment is not a YES/NO position.
2. **Launch.** Once the vault reaches its target, anyone can launch it. PREDICT opens the pm-AMM market at the price the committers set.
3. **Trade.** Traders buy YES or NO, and can sell back to the pool any time before expiry, with a test wallet saved in their browser, or with Phantom, Solflare or Backpack. Fuse session limits (one market, a one-hour budget, a slippage cap) are checked before each trade, and PREDICT enforces the signed minimum output on-chain.
4. **Climb the ranks.** Each market's standings rank wallets by result: mUSDC from sells, minus mUSDC spent on buys, plus what their tokens are worth (live YES price while open; 1 mUSDC per winning token once resolved). Only finalized, Fuse-attested trades count.
5. **Exit or claim.** Liquidity providers can withdraw before resolution (matched YES+NO pairs are redeemed to mUSDC straight away). After the creator resolves the market on-chain, winners claim and LPs claim their pool payout, from the market or from the vault view. Featured markets stay listed after they close, so standings and claims stay reachable.

## Why the pm-AMM

YES/NO tokens pay 0 or 1 at expiry, so their risk changes as the deadline approaches. An order book needs market makers quoting every market, and nobody will for a community race; LMSR needs a fixed up-front subsidy and its liquidity ignores time left; a constant-product pool prices a ratio, not a probability; parimutuel pools hide the price until entries close. PREDICT's pm-AMM prices outcomes as probabilities, quotes from the first second, and shrinks liquidity with √(time left) so LP losses arrive evenly rather than all at the end. Commitment Vaults let a community supply that opening liquidity before the market exists.

## Featured event: on-chain record

The "SOL above $200 on Sunday" event ran on Solana devnet from vault backing through launch and trading:
2 backings (20 mUSDC), market launch and 4 finalized Fuse trades (2 buys, 2 sells), each linked to Solscan in
**[docs/ONCHAIN_PROOF.md](docs/ONCHAIN_PROOF.md)**. All wallets are team-controlled or unverified; none are
counted as independent users. Resolution and claims have not run yet.

## Traction you can check

The scoreboard counts only **finalized** devnet PREDICT buys and sells that:

- carry a short-lived Fuse attestation bound to the wallet, market, blockhash, side, action (buy or sell), amount and minimum output;
- contain exactly one PREDICT swap between mUSDC and an outcome token, with token movements matching the attested amount to the unit (mUSDC spent on a buy, outcome tokens sold on a sell). YES↔NO swaps are not counted.

The submission checker verifies vault creation, commitments, launch, finalized YES and NO buys, a sell, resolution and a trader claim on the featured market. Include the optional committer payout to show both roles through settlement.

Swaps reported before finality are finalized by the server in the background, so a trade counts even if the tab closed. Trades made outside this app don't count.

## Tested against the real program

`tools/lifecycle-sim` runs the PREDICT program natively inside the Solana runtime (`solana-program-test`, with the real SPL Token, ATA and Memo programs). It drives the whole flow through Fuse's own code: the SDK client's `send.*` calls, the tagged swap builder, the server's attestation, verifier and receipt store, the exact quotes, the LP-exit loop and the standings. See [tools/lifecycle-sim/README.md](tools/lifecycle-sim/README.md).

## Who enforces what

| Rule | Enforced by |
|---|---|
| Minimum output on every swap | PREDICT program, on chain |
| Vault target, commit window, launch | PREDICT program, on chain |
| Resolution and claims | PREDICT program; the market creator resolves |
| Per-trade limit, hourly budget, slippage cap | Fuse, in the browser, rechecked after the wallet popup and before broadcast |
| Which trades count toward standings | Fuse server: HMAC attestation bound to wallet, market, blockhash, side, action, amount and minimum output, valid 120 s, plus the finalized transaction's token movements |
| Server signing keys | None. Fuse never holds user funds or keys; the attestation key only signs trade reviews |

See [SECURITY.md](SECURITY.md) for the threat model and how to report a problem.

## Repository map

| Path | What it is |
|---|---|
| `apps/predict` | The event page (Vite). Wallets, quotes, trade blockers, standings, claims |
| `src/predict` | Server side of PREDICT: attestation, receipt verification, standings, lifecycle proof, events catalog |
| `src/http` | Node HTTP server and rate-limited public verification |
| `scripts` | Preflight, events check, submission check, vault and market tooling |
| `tools/lifecycle-sim` | Runs the real PREDICT program in `solana-program-test` through Fuse's own code |
| `tests` | `node --test` suite |
| `contracts/fuse-anchor` | Fuse Anchor program (perps lab only) |
| `deploy`, `render.yaml` | Docker and Render deployment |

## Run it

Node 24.

```bash
npm ci && npm --prefix apps/predict ci
npm --prefix apps/predict run build
cp .env.example .env    # set PREDICT_ATTESTATION_KEY (openssl rand -hex 32) and a dedicated devnet RPC
npm start               # http://localhost:8787
npm test
npm run check          # tests + app check, the gate before any push
```

Deploy with `render.yaml` or `deploy/Dockerfile`; [docs/PREDICT_V2_WINNING_HANDOFF.md](docs/PREDICT_V2_WINNING_HANDOFF.md) has the full checklist and the demo script.

## Limits, read these before you believe us

- PREDICT markets resolve manually by their creator; there is no oracle.
- PREDICT has upgrade authority and no third-party audit.
- Fuse session limits are enforced in the browser and rechecked after the wallet popup, before broadcast; PREDICT enforces the minimum output on-chain.
- Standings rank wallets, not people. One person can trade from several wallets; final standings depend only on each wallet's own trades and the onchain result.
- Devnet test funds only.

## Experimental: perps lab (not part of the hackathon submission)

`/perps/` puts a prediction market's probability in charge of a SOL-PERP position, inside limits a Solana program enforces. It is a separate experiment, not linked from the event app, and not counted as PREDICT traction. Its devnet fills are simulated. See [docs/PERPS_LAB.md](docs/PERPS_LAB.md).

- **Signal:** a Solana-settled prediction market read from [Jupiter Prediction Markets](https://developers.jup.ag/docs/prediction) (`EVENT_SOURCE=jupiter`).
- **Policy:** the Fuse program on Solana commits the probability → exposure curve, a $30 hard cap, a kill line and an expiry, and rejects any target off the curve.
- **Execution:** Velocity on mainnet (`PERP_ADAPTER=velocity`). On devnet, a **simulated** venue (`PERP_ADAPTER=sim`); see the note below.
- **Evidence that lasts:** the last run that passes the verifier is recorded on the data disk. If the signal market closes or the server restarts, `/perps/` keeps showing that run, labelled as recorded.
- **Quote gates:** `policy.example.json` accepts up to a 15% spread and $5 of top-of-book depth, set for Jupiter's thin books in this run. Tighten both before any real money.

### Verified devnet run

Mandate `fuse_3f068e13f3`, Fuse account `AQHD73ShXr4eW5CDeC89kPzrXrpNUWrkLU9xm2kA8TAY`, program `C43aRCCQyAw28vCZ4GRTr8yPt7dTc8CbiY26VdZRRcEv`. Signal: Jupiter market `POLY-7477783`, "Solana above $70 on December 7?" (YES ≈ 0.60), which the curve maps to a $25 SOL-PERP long. The public verifier (`POST /api/verify`) returned **VERIFIED, 11/11 checks** for this run on 2026-12-01.

| # | Step | Devnet transaction |
|---|---|---|
| 1 | Mandate created (`init_fuse`) | [3QeabapzJ…](https://solscan.io/tx/3QeabapzJq569xx71Ls1EH5g8fiRdsyJEsorizq8tZsJ8RKSjWEih6DhTat4ucJtqNh799mAKXHTvjvnzUYnCrEG?cluster=devnet) |
| 2 | Armed (`arm_fuse`) | [26zs1v3Z…](https://solscan.io/tx/26zs1v3ZV2PWPvVB8zGK6tPa91T2Yp3xB4vrjTG7GDXEKSoddtC3xXL8A1uEkD1bDN5iTdiWqxDyKd7m3FionjvG?cluster=devnet) |
| 3 | Jupiter probability recorded (`accept_observation`) | [zgUS6uHM…](https://solscan.io/tx/zgUS6uHMfjpAYkX3yWWYaWcWWUkVg4MrC63NZS56r9TacjyNe4Bjddp2z9HQeT9T9JZ61ZenUkQ5yysbL1KvH8E?cluster=devnet) |
| 4 | $25 target approved by the program (`set_target`) | [3k9b12Po…](https://solscan.io/tx/3k9b12PSpJoTwFxsimixYCn1VXy16PXLEJzs5Q42ueY9YTacsmzd69uWEZeP7bcKLFmguZC9vEQ9nuFvetCfPyYw?cluster=devnet) |
| 5 | Simulated fill: open 0 → 0.3466 SOL | [25H5cqht…](https://solscan.io/tx/25H5cqhtGHoAtuBM6moNYe4LGF8fQcYEYTtfsKCQtMZrYaVxTNSgo3dKHcbtVrjdjPDSaQzywkwfbeLAFxvPzHGs?cluster=devnet) |
| 6 | Fill receipt anchored (`record_fill`) | [53toEQbY…](https://solscan.io/tx/53toEQbYwhx5ZnsGvXdwKeDUzqYJesTFj8gqZhQ72Po2FtkuWpLhuBFtMKaR42KUUqj6BFJsELzbjBCEasGVWMVz?cluster=devnet) |
| 7 | Kill (`trigger_authorized_kill`) | [4yJLVLDW…](https://solscan.io/tx/4yJLVLDWfpC4mcsouJiHTwfVjENhmbb1sW8AJ9QwK2bKHHT85oy3B9jrKsVorBDBBxoomSXKedP3b9rPPg5AaAyZ?cluster=devnet) |
| 8 | $0 target approved (`set_target`) | [3BCdaoKE…](https://solscan.io/tx/3BCdaoKEWCbUSddDW5cxygMPQytU1bVsmAU6anU16FTeFZ6Z4LfM4mb7ynViv1dE27dcy6rnT28RWLsyT688Vrax?cluster=devnet) |
| 9 | Simulated fill: close 0.3466 → 0 SOL | [5zVvYG6Q…](https://solscan.io/tx/5zVvYG6Q2q6Vspp2CJ6vMravmRdRckVzvjbxmDxkC9pxsQYiTdpeJydjjCjRkMuM9Rvju2eERuiAvA4XDoaSL2FE?cluster=devnet) |
| 10 | Close receipt anchored (`record_fill`) | [36hRTwoV…](https://solscan.io/tx/36hRTwoVyBaHzyBMoy6j2wzAxjQftBetPjhWMTDfdWjkXVtNPBNKivAwkbyZg7SRoC1ofijuxE7u6voHL2BZFQxj?cluster=devnet) |

**Why devnet fills are simulated.** Velocity's devnet SOL-PERP oracle has not updated for about 44 days (`oracle_delay=9591130` slots), so the venue rejects every devnet order ("oracle not valid for low risk fills"). Velocity mainnet's oracle is live. The `sim` venue fills at **Velocity's live mainnet SOL-PERP oracle price** and writes one devnet memo transaction per fill (steps 5 and 9), signed by the venue wallet and labelled `KULT-FUSE SIMULATED FILL`. The verifier re-reads that memo from chain. Everything else in the table is a real Fuse program instruction. On mainnet, set `PERP_ADAPTER=velocity`; `sim` refuses to run outside devnet.
