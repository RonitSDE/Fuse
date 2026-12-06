// Pure display helpers. No DOM access, so they run under node:test as well as in the browser.

export const DEVNET = 'devnet';
export const MICRO = 1e6;

export function format(n, digits = 2) {
  return n != null && Number.isFinite(Number(n))
    ? Number(n).toLocaleString('en-US', { maximumFractionDigits: digits })
    : '—';
}

export const short = s => (s ? `${s.slice(0, 5)}…${s.slice(-5)}` : '—');
export const shortWallet = s => `${s.slice(0, 4)}…${s.slice(-4)}`;
export const pct = (fraction, digits = 1) => `${(fraction * 100).toFixed(digits)}%`;
export const fromRaw = raw => raw / MICRO;
export const upper = side => String(side).toUpperCase();

/** "+1.25", "−0.40", "0" — uses a real minus sign. Null renders as a dash. */
export function signed(v, digits = 2) {
  if (v === null || v === undefined) return '—';
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${sign}${format(Math.abs(v), digits)}`;
}
export const toneOf = v => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/** Time left until a unix-seconds timestamp, compact: "2d 4h", "3h 12m", "7m". */
export function timeLeft(endTs, { now = Date.now() / 1000, closed = 'Closed', underMinute = '1m' } = {}) {
  const s = Math.round(endTs - now);
  if (s <= 0) return closed;
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m` : underMinute;
}

export const shortDateTime = ts =>
  new Date(ts * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export const solscanAccount = address => `https://solscan.io/account/${encodeURIComponent(address)}?cluster=${DEVNET}`;
export const solscanTx = signature => `https://solscan.io/tx/${encodeURIComponent(signature)}?cluster=${DEVNET}`;

/** 1 → 'yes', 2 → 'no', anything else → null. */
export const winningSideOf = market => (market?.winningSide === 1 ? 'yes' : market?.winningSide === 2 ? 'no' : null);
