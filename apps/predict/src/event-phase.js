// Event page phase and the launch transition, kept free of DOM and RPC so they can be tested.
//
// Phases: loading → funding → launching → opening → live → closed → resolved.
// "opening" is the gap between the vault reporting a launch and the launched market being read
// from chain. The page must leave it on its own, in the same tab, without a reload.

export function eventState({ event, vaults = [], markets = [], selected = null, now = Date.now() / 1000 }) {
  const vault = event?.vaultPda ? vaults.find(v => v.vaultPda === event.vaultPda) || null : null;
  const marketPda = event?.marketPda || (vault?.launched ? vault.market : null) || null;
  const market = marketPda
    ? (selected?.marketPda === marketPda ? selected : markets.find(m => m.marketPda === marketPda)) || null
    : null;
  let phase = 'loading';
  if (market) phase = market.resolved ? 'resolved' : market.endTs > now ? 'live' : 'closed';
  else if (vault?.launched) phase = 'opening';
  else if (vault) phase = vault.commitEndTs > now ? 'funding' : 'launching';
  return { vault, market, marketPda, phase };
}

// How often the event page should re-read its vault. Fast around the launch so trading opens on
// screen within seconds; the regular 30 s refresh covers everything else.
export function eventPollMs({ phase, vault, now = Date.now() / 1000 }) {
  if (phase === 'launching' || phase === 'opening') return 5_000;
  if (phase === 'funding' && vault && vault.commitEndTs - now < 90) return 5_000;
  if (phase === 'loading') return 10_000;
  return 30_000;
}

// Reads the launched market straight from chain and hands it to the page. Retries with backoff
// until it succeeds, so one slow or failed RPC read can't strand the page on "opening".
export function createMarketSync({ fetchMarket, onMarket, clock = () => Date.now(), retryMs = [2_000, 4_000, 8_000, 15_000] }) {
  let target = null, inflight = false, failures = 0, nextAt = 0, done = false;
  return {
    async sync(marketPda) {
      if (!marketPda) return false;
      if (marketPda !== target) { target = marketPda; failures = 0; nextAt = 0; done = false; }
      if (done || inflight || clock() < nextAt) return false;
      inflight = true;
      try {
        const market = await fetchMarket(marketPda);
        if (!market || market.marketPda !== target) throw Error('Launched market not readable yet');
        done = true;
        onMarket(market);
        return true;
      } catch {
        nextAt = clock() + retryMs[Math.min(failures, retryMs.length - 1)];
        failures += 1;
        return false;
      } finally {
        inflight = false;
      }
    },
    reset() { target = null; inflight = false; failures = 0; nextAt = 0; done = false; },
    get state() { return { target, inflight, failures, nextAt, done }; }
  };
}

// Puts a freshly read market into the list (replacing a stale copy) without reordering the rest.
export function upsertMarket(markets, market) {
  const i = markets.findIndex(m => m.marketPda === market.marketPda);
  if (i === -1) return [market, ...markets];
  const next = markets.slice(); next[i] = market; return next;
}

// "Open in wallet" links for spectators who scanned the QR with their phone camera. These are the
// wallets' documented browse universal links; the event opens in the wallet's own browser, where
// the wallet is already connected-ready. Only https pages can be handed over.
export function walletBrowseLinks(pageUrl) {
  let page;
  try { page = new URL(pageUrl); } catch { return []; }
  if (page.protocol !== 'https:') return [];
  const url = encodeURIComponent(page.href), ref = encodeURIComponent(page.origin);
  return [
    { id: 'phantom', label: 'Open in Phantom', href: `https://phantom.app/ul/browse/${url}?ref=${ref}` },
    { id: 'solflare', label: 'Open in Solflare', href: `https://solflare.com/ul/v1/browse/${url}?ref=${ref}` }
  ];
}

// The event's on-chain record, from /api/predict/stats?market=. Finalized, Fuse-attested swaps only.
export function formatEventRecord(stats) {
  if (!stats || !Number.isFinite(stats.finalizedSwaps)) return null;
  const money = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const short = s => `${String(s).slice(0, 4)}…${String(s).slice(-4)}`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return {
    traders: String(stats.uniqueTradingWallets ?? 0),
    trades: String(stats.finalizedSwaps),
    split: `${plural(stats.buys ?? 0, 'buy')} · ${plural(stats.sells ?? 0, 'sell')}`,
    volume: money(stats.mUsdcVolume),
    fees: money(stats.feeEstimationMUsdc),
    receipts: (stats.receipts ?? []).slice(0, 3).filter(r => /^[1-9A-HJ-NP-Za-km-z]{43,90}$/.test(r.signature ?? '')).map(r => ({
      text: `${r.action === 'sell' ? 'Sold' : 'Bought'} ${r.side === 'no' || r.side === 2 ? 'NO' : 'YES'} · ${money(r.action === 'sell' ? r.received : r.spent)} mUSDC · ${short(r.wallet)}`,
      href: `https://solscan.io/tx/${encodeURIComponent(r.signature)}?cluster=devnet`
    }))
  };
}
