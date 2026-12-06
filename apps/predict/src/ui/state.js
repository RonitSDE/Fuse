// One shared, mutable view state for the page, plus a tiny event bus so feature modules can react
// to changes (market, wallet, journal, busy) without importing each other's render functions.
import { getWallet } from '../predict-client.js';
import { loadTradeSession } from '../trade-session.js';

export const state = {
  markets: [],
  selected: null,
  side: 'yes',
  quote: null,
  sellQuote: null,
  held: { yes: 0, no: 0 },
  busy: false,
  walletBalance: null,
  lastRefreshAt: 0,
  filters: { query: '', category: 'all', sort: 'ending' },
  heroMarket: null,

  vaults: [],
  selectedVault: null,
  vaultSide: 'yes',
  linkedMarket: null,
  lifecycleProof: null,

  activeEvent: null,
};

const listeners = new Map();
export function on(topic, fn) {
  if (!listeners.has(topic)) listeners.set(topic, new Set());
  listeners.get(topic).add(fn);
}
export function emit(topic, payload) {
  for (const fn of listeners.get(topic) ?? []) fn(payload);
}

export function currentWallet() {
  try { return getWallet()?.publicKey.toBase58() || null; } catch { return null; }
}

export const mandate = () => loadTradeSession(currentWallet());

export function setBusy(flag) {
  state.busy = flag;
  emit('busy', flag);
}

/** Run an action with the page marked busy. Ignores the call if something else is running. */
export async function whileBusy(action) {
  if (state.busy) return undefined;
  setBusy(true);
  try { return await action(); } finally { setBusy(false); }
}
