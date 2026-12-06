// Pure market rules: status, categories, filtering, and what blocks a trade. Unit-tested in tests/predict-ui-rules.test.mjs.
import { format, winningSideOf, upper } from './format.js';

export const isOpen = (m, now = Date.now() / 1000) => !!m && !m.resolved && m.endTs > now;

export function marketStatus(m) {
  if (!m.resolved) return 'Closed · awaiting result';
  const side = winningSideOf(m);
  return side ? `Resolved · ${upper(side)} won` : 'Resolved';
}

export const CATEGORIES = [['all', 'All'], ['crypto', 'Crypto'], ['stocks', 'Stocks'], ['solana', 'Solana network'], ['macro', 'Macro'], ['other', 'Other']];
export const categoryLabel = id => CATEGORIES.find(([key]) => key === id)?.[1] ?? 'Other';

export function categoryOf(name) {
  const n = String(name || '');
  if (/mainnet|\bslot\b|\btps\b/i.test(n)) return 'solana';
  if (/\b[A-Z]{2,5}x\b/.test(n)) return 'stocks';
  if (/\b(BTC|ETH|SOL|BNB|XRP|DOGE)\b|\$[A-Za-z]/.test(n)) return 'crypto';
  if (/\b[A-Z]{3}\/[A-Z]{3}\b|\brate\b|\bCPI\b|\bFed\b/i.test(n)) return 'macro';
  return 'other';
}

export function categoryCounts(markets) {
  const counts = { all: markets.length };
  for (const m of markets) { const c = categoryOf(m.name); counts[c] = (counts[c] || 0) + 1; }
  return counts;
}

const priceOrHalf = m => (Number.isFinite(m.price) ? m.price : 0.5);
const SORTS = {
  ending: (a, b) => a.endTs - b.endTs,
  uncertain: (a, b) => Math.abs(priceOrHalf(a) - 0.5) - Math.abs(priceOrHalf(b) - 0.5),
  yes: (a, b) => priceOrHalf(b) - priceOrHalf(a),
  no: (a, b) => priceOrHalf(a) - priceOrHalf(b),
};

/** Search, category and sort. Returns a new array; the input is not mutated. */
export function filterMarkets(markets, { query = '', category = 'all', sort = 'ending' } = {}) {
  const q = query.trim().toLowerCase();
  return markets
    .filter(m => (category === 'all' || categoryOf(m.name) === category)
      && (!q || m.name.toLowerCase().includes(q) || String(m.marketId).includes(q)))
    .sort(SORTS[sort] ?? SORTS.ending);
}

/** The next live market to close, for the hero card. */
export const nextToClose = (markets, now) =>
  markets.filter(m => isOpen(m, now) && Number.isFinite(m.price)).sort((a, b) => a.endTs - b.endTs)[0] || null;

/**
 * The first thing the user must fix before a buy, in the order they would fix it.
 * Returns { short, long } or null when the trade may go ahead.
 */
export function tradeBlocker({ wallet, balance, amount, maxSingle, pendingSwap, session, check }) {
  if (!wallet) return { short: 'Start a test wallet', long: 'Start with a Devnet test wallet: tap Get test funds.' };
  if (balance === 0) return { short: 'No mUSDC balance', long: "You don't have any mUSDC yet. Tap Get test funds to receive free Devnet mUSDC." };
  if (balance != null && amount > balance) return { short: 'Not enough mUSDC', long: `Not enough balance: you have ${format(balance)} mUSDC but this trade needs ${amount}. Lower the amount or get test funds.` };
  if (Number.isFinite(maxSingle) && amount > maxSingle) return { short: `Over ${maxSingle} mUSDC trade limit`, long: `This trade is ${amount} mUSDC but your Max per trade limit is ${maxSingle}. Lower the amount or raise Max per trade.` };
  if (pendingSwap) return { short: 'Previous swap pending', long: 'Your previous swap is still awaiting finality. Wait for its receipt before trading again.' };
  if (!session) return { short: 'Approve limits to trade', long: 'Approve your session limits (Approve limits) to start trading.' };
  if (check?.status !== 'ALLOW_AS_APP_CHECK') return { short: 'Trade unavailable', long: check?.reason ?? 'Trade unavailable' };
  return null;
}

/** 0 commit · 1 launch · 2 trade · 3 resolve; -1 with no vault. */
export function lifecycleStage(vault, market, canCommit, now = Date.now() / 1000) {
  if (!vault) return -1;
  if (!vault.launched) return canCommit ? 0 : 1;
  if (market?.resolved || market?.endTs <= now) return 3;
  return market ? 2 : 1;
}
