# On-chain proof (Solana devnet)

Two separate records:
1. **"SOL above $200 on Sunday" event**: backing, launch and trades. Resolution pending.
2. **[Team Devnet test](#team-devnet-test--0-verified-independent-users)**: the full lifecycle, including resolution and real winner and backer payouts.

## "SOL above $200 on Sunday" event

Every row below is a finalized **Solana devnet** transaction on the PREDICT pm-AMM program
(`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`). All transactions succeeded. Click a link to check it on Solscan.
mUSDC is PREDICT's devnet test token; it has no monetary value.

**All wallets below are team-controlled or unverified. None are counted as independent users.**

| What | Address |
|---|---|
| Vault | [`Bo9ko8YzgbLrnBZhQG3ioGmiZcnngGjU9eygsTqm3BFY`](https://solscan.io/account/Bo9ko8YzgbLrnBZhQG3ioGmiZcnngGjU9eygsTqm3BFY?cluster=devnet) |
| Market (launched from the vault) | [`5uxP6ZubXVhgMmfVV8qr9jKTv6Q4jZpbg9XM2BX6wyWF`](https://solscan.io/account/5uxP6ZubXVhgMmfVV8qr9jKTv6Q4jZpbg9XM2BX6wyWF?cluster=devnet) |
| Rule | YES if the Pyth SOL/USD price at 00:00:00 UTC on Sunday 6 Dec 2026 is above $200.00, else NO |

## Lifecycle

| # | Time (UTC) | Step | Wallet | Label | Detail | Transaction |
|---|---|---|---|---|---|---|
| 1 | 2026-12-01 15:08 | Vault created | `LoCpm5…1GDw` | team (creator) | target 20 mUSDC | [`2qPwp9…`](https://solscan.io/tx/2qPwp9dqcB5ZSLkauDv68DamF6ydr46w7NBN9H3cScSCt61M1p28dfCTMjbCf8NLa9DBgtrU4GVyatDjnXGF3omC?cluster=devnet) |
| 2 | 2026-12-01 15:27 | Backed the vault | `AXUG8Y…u6aR` | team | 10 mUSDC | [`5vkc4f…`](https://solscan.io/tx/5vkc4f67FjymFHYjAC5FTjAUZz5CcjwWEPUVe6xdDFkG1sGSNV8VMzfhaiHpau9MA5ocR11Ktoz5VWgfMhcjTPBX?cluster=devnet) |
| 3 | 2026-12-01 15:27 | Backed the vault | `FXFGHW…ooAT` | team | 10 mUSDC | [`581Daq…`](https://solscan.io/tx/581DaqvFTaJ3AuBnAicWxpbpUSFH1pA8QBzDkfiRCpWQU4tNq9rPCskCB7bz2KuyxXe7CN3BrYjLP6hDHu9g8We9?cluster=devnet) |
| 4 | 2026-12-01 15:38 | Market launched from the vault | `LoCpm5…1GDw` | team (creator) | 20 mUSDC of liquidity | [`2y6fzc…`](https://solscan.io/tx/2y6fzca1qvepxJ7DGbgDhPuwPCLk89UGC6ucWTfVN2eJpTTpjvGwjsGEj5PnrJPzn1xwai18cZ5XAxq41fVMHuzH?cluster=devnet) |
| 5 | 2026-12-01 15:39 | Buy YES | `AXUG8Y…u6aR` | team | 2.00 mUSDC → 3.80 YES | [`5tTtaf…`](https://solscan.io/tx/5tTtaf5cPKukDXDPCDXzKW54ka5mubB2ahqAyBCYgCAH8Rwya2GGuQc7prwNov77w2MKSCuYTixmQMMB1ZY5TxtE?cluster=devnet) |
| 6 | 2026-12-01 15:39 | Sell YES | `AXUG8Y…u6aR` | team | 1.88 YES → 0.96 mUSDC | [`66SVBH…`](https://solscan.io/tx/66SVBHtJgfrfXebmEPB3v2mf3zAVGuy5sA67bUtC78Y2Eqiz3MVXVuyxntS8NJxro9DPYyLAqoXzfgMBpQ6SGENp?cluster=devnet) |
| 7 | 2026-12-01 15:54 | Buy YES | `87nfHY…oY3f` | unverified (not counted as independent) | 5.00 mUSDC → 8.90 YES | [`UWAww9…`](https://solscan.io/tx/UWAww9qREuTp9jrqEE2RvMVk9xty1NMTPr6qmGGE44WfgQZbsQvzdtiFkbW3cDbG7qKoJTxB7Q7tqNq8reKn3y5?cluster=devnet) |
| 8 | 2026-12-01 15:55 | Sell YES | `87nfHY…oY3f` | unverified (not counted as independent) | 4.00 YES → 2.23 mUSDC | [`uEQPBq…`](https://solscan.io/tx/uEQPBq11wyvU46TzvphrDbNpy2jyqN8C8SVEN4khnThoZaTTQKq5VzyyVsgzBv2giyWtAEj6dAwXJojcNqTyY7n?cluster=devnet) |
| 9 | after 2026-12-06 00:00 | Resolution | — | — | **Not done yet**: the market closed but hasn't been resolved | — |
| 10 | — | Winner claims / backer payout | — | — | **Not done yet**: needs the resolution first | — |

Trades 5–8 each carry a signed Fuse memo (`kult-fuse:predict:v3:…`), which shows they went through the Fuse app.

## Totals (from the rows above)

- Backing: 20 mUSDC from 2 team wallets
- Trades: 4 finalized swaps (2 buys, 2 sells), 7.00 mUSDC bought, 3.20 mUSDC received from sells
- Trading wallets: 2 (1 team, 1 unverified); independent users counted: **0**

## Not shown here

- The "$62 Monday" vault (`6yyNZYiNdRwYuCHWfRJ5SFahMF47cLZE233v8e5rZoGk`) was created on 2026-12-07 but received no backing and never launched.
- Resolution and claims for this market have not run yet. They need the market authority wallet `LoCpm5…1GDw`.

---

# Team Devnet test · 0 verified independent users

A complete lifecycle, backing through **resolution and real payouts**, run by the team on the deployed app on
Solana devnet. It is a **team test market** ("Fuse lifecycle test"), separate from the $200 and $62 events above.
It had no external price rule: the team resolved it to exercise settlement. All 13 transactions are finalized and
succeeded. Source: [`predict-lifecycle-smoke-test.json`](../predict-lifecycle-smoke-test.json).

| What | Address |
|---|---|
| Vault | [`8dfkGh…kGPz`](https://solscan.io/account/8dfkGhuEPDxmVWGJLDJb6c8QXf54AXz1kgfh2cYjkGPz?cluster=devnet) |
| Market | [`4h6hM3…QCHt`](https://solscan.io/account/4h6hM3cKpkVpiNJF9Sxthd5BwYP3ce4nfB3TUmQT9CHt?cluster=devnet) |

| # | Time (UTC) | Step | Wallet | Label | Detail | Transaction |
|---|---|---|---|---|---|---|
| 1 | 2026-12-01 16:09:02 | Vault created | `LoCpm5…1GDw` | team (creator) | target 20 mUSDC | [`4pJDmn…`](https://solscan.io/tx/4pJDmnpGpbjE6VExM5RspddsoKbnHiCuXws1uxRXjdnH2WhtRm8dXq36H51s5yaP4iXhbYHaJbLDLTEEM6wcrPTo?cluster=devnet) |
| 2 | 2026-12-01 16:09:03 | Backed the vault | `AXUG8Y…u6aR` | team | 10 mUSDC | [`5PJ97K…`](https://solscan.io/tx/5PJ97K7hTngezNKP4LQPuhzYHBx23HeC2Qdy2qHQD7pZoKsT5SeWTs8E3HVctreF2yCGtwn9Dv97WH2ccYP2XULg?cluster=devnet) |
| 3 | 2026-12-01 16:09:04 | Backed the vault | `FXFGHW…ooAT` | team | 10 mUSDC | [`2p85GN…`](https://solscan.io/tx/2p85GNN2szpeZpMZJc9uLLMs7dy5QC6B4KBPLmtTapC53tg4L4P8AfUJ6Lv88WvhQaYmCrPddkUhWK6EttmGaKjW?cluster=devnet) |
| 4 | 2026-12-01 16:10:36 | Market launched from the vault | `LoCpm5…1GDw` | team (creator) | 20 mUSDC liquidity | [`5Wxngq…`](https://solscan.io/tx/5WxngqgShwu3r5WJQ3iwBqBfR71j1wFnLDvB8NNTCMT4VGHtv4CNBDU7VqabK3DbQ79wqaN6bgqQWzyLDBJVqF3v?cluster=devnet) |
| 5 | 2026-12-01 16:10:38 | Buy YES | `AXUG8Y…u6aR` | team | 3.00 mUSDC → 5.63 YES | [`2oFFSg…`](https://solscan.io/tx/2oFFSgiKee48Xh7pyRJMVz76hY3hgobN5w929cVHaVxjUVuyyZBwm9rjwfinZ5o9cgJ3hM9rHroQfqtcp8y1i3vR?cluster=devnet) |
| 6 | 2026-12-01 16:10:45 | Buy NO | `FXFGHW…ooAT` | team | 3.00 mUSDC → 6.13 NO | [`meEqT2…`](https://solscan.io/tx/meEqT2TqhXH38XFUcwWrudQMnrbJVVEEKEUpALNua3g1ccPewsjmfdh3r3LamvoVgrq7AULPm7X9Cp1BmMJ6jX1?cluster=devnet) |
| 7 | 2026-12-01 16:10:52 | Buy YES | `AXUG8Y…u6aR` | team | 2.00 mUSDC → 3.83 YES | [`5j5re9…`](https://solscan.io/tx/5j5re9nbt6NP7L1NVg6sUH5gPrDA1C8FUAwVQLAav11TLxPujTGDoJC1X4v42QvrDT4CUZJcKY9XBRCnM5dQfQq8?cluster=devnet) |
| 8 | 2026-12-01 16:10:59 | Sell YES | `AXUG8Y…u6aR` | team | 2.79 YES → 1.41 mUSDC | [`uW2PdN…`](https://solscan.io/tx/uW2PdNSgYvGyzPoP8ZiXeGwxZxXnKXQDALbnWHXcaSvQctiiUg5As18U4VKfXAoBJsn6hGs1MpNonnhN775La2o?cluster=devnet) |
| 9 | 2026-12-01 16:17:46 | Market resolved **YES** | `LoCpm5…1GDw` | team (creator) | after close at 16:17:32 | [`5LbSR3…`](https://solscan.io/tx/5LbSR3d5dG7UWADpcd3LUPGG5KrYxnMoWpXZVECWhC2cKxvp1q3upPkHrcjmgAx7rhukjzc4GHJ4JbfmbdqefTYZ?cluster=devnet) |
| 10 | 2026-12-01 16:17:48 | Winner payout | `AXUG8Y…u6aR` | team | 6.68 YES → **6.68 mUSDC** | [`2PYoup…`](https://solscan.io/tx/2PYoup9sHrsNMr2peJrG8mFuZywFpBANbv9HPNAmkzuwMK3gViTHPQKwZq74sieCSJnQprKWSk2Hf8WSh9awaEJj?cluster=devnet) |
| 11 | 2026-12-01 16:17:49 | Backer: LP allocation claimed | `FXFGHW…ooAT` | team | vault share of the pool | [`2qndtj…`](https://solscan.io/tx/2qndtjuFwtERWzs29UxgAkd5ud58Mj3nfrRvMVbMVz9XwGq7tJFPSobaiPixG4WNKp2WdT8zP4G33efiJMjaamyp?cluster=devnet) |
| 12 | 2026-12-01 16:17:51 | Backer: LP residuals claimed | `FXFGHW…ooAT` | team | 9.86 YES + 10.14 NO | [`2rEjGm…`](https://solscan.io/tx/2rEjGminva3qsdfsBKrag9tcgeJ3KhLeM1ajM4cztNfrcpiNM87e98bU1id882Jfg13MdEVpaLX9K431yYnacNtS?cluster=devnet) |
| 13 | 2026-12-01 16:17:52 | Backer payout | `FXFGHW…ooAT` | team | 9.86 YES → **9.86 mUSDC** | [`5Y9YFh…`](https://solscan.io/tx/5Y9YFhEmMEncBtSvzwVdZcBU3cwsTkrGXm9B1EX8ofHYG2PdMDE8RikwDzmfgW4FrcmNR5J5pWnZLgS42vXGyef5?cluster=devnet) |

Trades 5–8 carry the signed Fuse memo (`kult-fuse:predict:v3:…`). Wallets: 3, all **team**. Independent users: **0**.
