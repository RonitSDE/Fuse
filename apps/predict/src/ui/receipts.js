// Receipts: this browser's journal, finality tracking for pending swaps, and the public scoreboard.
import { connection, explorer } from '../predict-client.js';
import { $, el, externalLink, setText } from './dom.js';
import { format, short, upper } from './format.js';
import { journal, updateJournal, isPendingSwap, RECEIPT_LABELS } from './journal.js';
import { state, currentWallet, emit } from './state.js';
import { setStatus } from './status.js';

const SHOWN = 8;
const METRICS = ['metricWallets', 'metricTrades', 'metricVolume', 'metricRepeat', 'metricDaoFees'];

function proofEntry({ icon, title, label, signature, date, tone = '' }) {
  return el('div', { className: `proof-entry ${tone}`.trim() },
    el('span', { className: 'proof-ic', 'aria-hidden': 'true' }, icon),
    el('div', { className: 'proof-content' },
      el('strong', {}, title),
      el('span', {}, `${label} · `, externalLink(explorer(signature), short(signature)))),
    el('span', { className: 'proof-time' }, date.toLocaleDateString()));
}

const emptyNote = text => el('p', { className: 'empty' }, text);

function journalTitle(e) {
  const what = e.kind?.replaceAll('_', ' ') || `${e.action === 'sell' ? 'SELL ' : ''}${e.side ? upper(e.side) : 'Trade'}`;
  const size = e.amount > 0 ? ` · ${format(e.amount)}${e.action === 'sell' ? ' tokens' : ' mUSDC'}` : '';
  return what + size;
}

const toneFor = status => (status === 'FINALIZED' ? 'ok' : ['FAILED', 'EXPIRED', 'VERIFICATION_REJECTED'].includes(status) ? 'error' : '');

export function renderJournal() {
  const wallet = currentWallet();
  const entries = journal().filter(x => !wallet || x.wallet === wallet || !x.wallet);
  $('retryReceiptBtn').hidden = !entries.some(isPendingSwap);
  $('journal').replaceChildren(...(entries.length
    ? entries.slice(0, SHOWN).map(e => proofEntry({ icon: '↗', title: journalTitle(e), label: RECEIPT_LABELS[e.status] || 'Awaiting verification',
      signature: e.signature, date: new Date(e.at), tone: toneFor(e.status) }))
    : [emptyNote('Your Devnet transactions will appear here.')]));
}

const STATUS_MESSAGE = {
  FINALIZED: 'Finalized on Solana and recorded on the scoreboard.',
  CONFIRMED: 'Confirmed on Solana. Waiting for finality.',
  EXPIRED: 'Transaction expired before finality.',
  FAILED: 'Solana reported a failed transaction.',
  UNAVAILABLE: 'This legacy receipt was not found on Devnet.',
};

async function expiredOrMissing(row) {
  const [height, statuses] = await Promise.all([
    connection.getBlockHeight('finalized'),
    connection.getSignatureStatuses([row.signature], { searchTransactionHistory: true }),
  ]);
  const seen = Boolean(statuses.value[0]);
  if (!seen && Number.isFinite(row.lastValidBlockHeight) && height > row.lastValidBlockHeight) return 'EXPIRED';
  if (!seen && !Number.isFinite(row.lastValidBlockHeight) && Date.now() - row.at > 600_000) return 'UNAVAILABLE';
  return undefined;
}

function statusFromVerify(result, row) {
  if (result.state === 'finalized' && result.verified) return 'FINALIZED';
  return { confirmed: 'CONFIRMED', failed: 'FAILED', rejected: 'VERIFICATION_REJECTED' }[result.state]
    ?? (result.state === 'pending' && Date.now() - row.at > 120_000 ? expiredOrMissing(row) : undefined);
}

let checking = false;
/** Ask the API about the oldest pending swap and move it to its next state. */
export async function reconcileReceipts() {
  if (checking) return;
  const row = journal().find(isPendingSwap);
  if (!row) return;
  checking = true;
  try {
    const { signature, wallet, marketPda } = row;
    const response = await fetch('/api/predict/verify', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ signature, wallet, marketPda }), signal: AbortSignal.timeout(21000),
    });
    const result = await response.json();
    const status = await statusFromVerify(result, row);
    if (!status || status === row.status) return;
    updateJournal(signature, { status, reason: result.reason });
    if (!state.busy && wallet === currentWallet()) {
      setStatus(status === 'VERIFICATION_REJECTED' ? result.reason : STATUS_MESSAGE[status], ['FINALIZED', 'CONFIRMED'].includes(status) ? 'ok' : 'error');
      if (status !== 'CONFIRMED') emit('receipt-settled');
    }
    if (status === 'FINALIZED') emit('receipt-finalized');
  } catch {
    // Keep the saved signature pending during a temporary RPC or API outage.
  } finally {
    checking = false;
  }
}

export async function loadStats() {
  try {
    const response = await fetch('/api/predict/stats', { cache: 'no-store', signal: AbortSignal.timeout(9000) });
    if (!response.ok) throw new Error('Stats unavailable');
    const data = await response.json();
    setText({
      metricWallets: format(data.uniqueTradingWallets), metricTrades: format(data.finalizedSwaps),
      metricVolume: format(data.mUsdcVolume, 6), metricRepeat: format(data.repeatTraders), metricDaoFees: format(data.observedDaoFeesMUsdc, 6),
    });
    if (Number.isFinite(data.sells)) $('metricTrades').title = `${data.buys ?? 0} buys · ${data.sells} sells`;
    $('publicFeed').replaceChildren(...(data.receipts.length
      ? data.receipts.slice(0, SHOWN).map(e => proofEntry({ icon: '✓', tone: 'ok',
        title: `${e.action === 'sell' ? 'SELL ' : ''}${upper(e.side)} · ${format(e.action === 'sell' ? e.received : e.spent)} mUSDC · ${short(e.wallet)}`,
        label: 'FINALIZED', signature: e.signature, date: new Date(e.time * 1000) }))
      : [emptyNote('No finalized Fuse swaps yet.')]));
  } catch {
    for (const id of METRICS) $(id).textContent = '—';
    $('publicFeed').replaceChildren(emptyNote('Scoreboard temporarily unavailable.'));
  }
}
