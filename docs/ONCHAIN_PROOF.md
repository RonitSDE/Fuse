# On-chain proof: the "SOL above $200 on Sunday" event (Solana devnet)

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
