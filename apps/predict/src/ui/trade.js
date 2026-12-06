// The trade card: session limits, side choice, live quote, and the buy.
import { evaluatePrediction } from '../../../../src/predict/policy.mjs';
import { refreshMarket, exactQuote, minForBps, getMusdcBalance, buyPrediction } from '../predict-client.js';
import { saveTradeSession, startTradeSession } from '../trade-session.js';
import { $, setText, setWidth, renderToggle } from './dom.js';
import { format, pct, upper, fromRaw, solscanAccount } from './format.js';
import { hasPendingSwap } from './journal.js';
import { tradeBlocker } from './market-rules.js';
import { state, currentWallet, mandate, emit } from './state.js';
import { setStatus } from './status.js';
import { runSwap } from './transactions.js';
import { refreshBalance } from './wallet-view.js';

const MIN_AMOUNT = 0.1, MAX_AMOUNT = 100;
const SIDE_BUTTONS = [['sideYes', 'yes'], ['sideNo', 'no']];
const LIMIT_INPUTS = ['maxSingle', 'maxTotal', 'slippage'];

export const getLimits = () => ({
  maxSingle: Number($('maxSingle').value), maxTotal: Number($('maxTotal').value), maxSlippageBps: Number($('slippage').value),
});
const tradeAmount = () => Number($('tradeAmount').value);
const direction = side => (side === 'yes' ? 'usdcToYes' : 'usdcToNo');

export function renderSide() { renderToggle(SIDE_BUTTONS, state.side); }

export function renderSession() {
  const session = mandate();
  const active = session?.expiresAtMs > Date.now();
  if (active) {
    $('maxSingle').value = session.maxSingle;
    $('maxTotal').value = session.maxTotal;
    $('slippage').value = session.maxSlippageBps;
  }
  for (const id of LIMIT_INPUTS) $(id).disabled = state.busy || active;
  $('armBtn').disabled = state.busy || active || !state.selected || !currentWallet();
  $('killBtn').disabled = !active;
  const until = active ? new Date(session.expiresAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  const where = session?.marketPda === state.selected?.marketPda ? 'Selected market' : 'Different market';
  setText({
    killBtn: session?.killed && active ? 'Resume session' : 'Pause session',
    sessionSpent: active ? `${format(session.spent)} / ${format(session.maxTotal)} mUSDC reserved` : 'No active session',
    sessionExpiry: active ? `${session.killed ? 'Paused · ' : ''}Locked until ${until} · ${where}` : 'Approve a one-hour budget for this market.',
  });
  setWidth('progressFill', active ? (100 * session.spent) / session.maxTotal : 0);
  $('tradeCard').dataset.session = active ? (session.killed ? 'paused' : 'active') : 'none';
}

function clearQuote() {
  state.quote = null;
  setText({ quoteOutput: '—', quoteFee: '—', quoteMinimum: '—', quotePayout: '—', mandateDecision: 'Waiting for live quote', tradeBtn: 'Review a live quote' });
  $('mandateDecision').className = '';
  $('tradeBtn').disabled = true;
}

function renderOdds(market) {
  if (!Number.isFinite(market?.price)) return;
  setText({ yesOdds: pct(market.price), noOdds: pct(1 - market.price) });
}

export function renderTradeHeader() {
  const m = state.selected;
  $('marketExplorer').classList.toggle('hidden', !m);
  if (!m) { $('tradeQuestion').textContent = 'Choose a market on the left'; return; }
  setText({ tradeQuestion: m.name, tradeExpiry: `Market #${m.marketId} · ends ${new Date(m.endTs * 1000).toLocaleString()}` });
  renderOdds(m);
  $('marketExplorer').href = solscanAccount(m.marketPda);
}

let quoteRevision = 0;
export async function makeQuote({ quiet = false } = {}) {
  const revision = ++quoteRevision;
  clearQuote();
  renderSession();
  if (!state.selected) return;
  const marketPda = state.selected.marketPda, side = state.side;
  try {
    const fresh = await refreshMarket(marketPda);
    if (revision !== quoteRevision || state.selected?.marketPda !== marketPda) return;
    state.selected = fresh;
    emit('market-refreshed', fresh);
    renderOdds(fresh);
    const amount = tradeAmount();
    if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) throw new Error(`Enter ${MIN_AMOUNT}–${MAX_AMOUNT} mUSDC`);
    const quote = exactQuote(fresh, direction(side), amount);
    quote.minRaw = minForBps(quote, getLimits().maxSlippageBps);
    quote.side = side;
    const wallet = currentWallet(), session = mandate();
    const check = evaluatePrediction({ mandate: session, market: fresh, proposal: {
      wallet, marketPda, side, amount, minOutRaw: quote.minRaw, quoteAtMs: quote.quoteAtMs, quoteMarketPda: marketPda } });
    state.quote = quote;
    const payout = fromRaw(quote.quotedRaw), profit = payout - amount;
    setText({
      quoteOutput: `${format(payout)} ${upper(side)}`,
      quotePayout: `${format(payout)} mUSDC (${profit >= 0 ? '+' : ''}${format(profit)})`,
      quoteFee: `${format(fromRaw(quote.feeRaw))} mUSDC est.`,
      quoteMinimum: `${fromRaw(quote.minRaw).toLocaleString('en-US', { maximumFractionDigits: 6 })} ${upper(side)}`,
    });
    $('quotePayout').className = profit >= 0 ? 'allowed' : 'denied';
    let balance = null;
    if (wallet) { try { balance = await getMusdcBalance(); } catch { /* RPC hiccup: fall through to the mandate check */ } }
    if (revision !== quoteRevision) return;
    const blocker = tradeBlocker({ wallet, balance, amount, maxSingle: getLimits().maxSingle, pendingSwap: hasPendingSwap(wallet), session, check });
    quote.allowed = !blocker;
    $('mandateDecision').textContent = blocker ? blocker.long : 'Within approved limits';
    $('mandateDecision').className = quote.allowed ? 'allowed' : 'denied';
    $('tradeBtn').disabled = state.busy || !quote.allowed;
    $('tradeBtn').textContent = quote.allowed ? `Approve ${amount} mUSDC to buy ${upper(side)}` : blocker.short;
    if (!quiet && !state.busy) setStatus(quote.allowed ? 'Check the minimum received before you approve.' : blocker.long);
  } catch (error) {
    if (revision !== quoteRevision) return;
    clearQuote();
    $('mandateDecision').textContent = error.message;
    if (!quiet) setStatus('Live quote unavailable. Refresh to try again.', 'error');
  }
}

export function markQuoteExpired() {
  if (!state.busy && state.quote && Date.now() - state.quote.quoteAtMs > 15_000) {
    $('tradeBtn').disabled = true;
    $('tradeBtn').textContent = 'Refresh expired quote';
  }
}

async function sendTrade() {
  if (!state.selected || !state.quote?.allowed) return;
  const approved = { ...state.quote }, wallet = currentWallet(), marketPda = state.selected.marketPda;
  const amount = fromRaw(approved.raw);
  await runSwap({
    action: 'buy', approved, amount,
    expiredText: 'Quote refreshed. Review it before approving.',
    preparingText: 'Preparing your approved Devnet swap…',
    successText: 'Swap broadcast. Check its receipt below.',
    requote: fresh => exactQuote(fresh, direction(approved.side), amount),
    async checkFunds() { if (await getMusdcBalance() < amount) throw new Error('Insufficient test mUSDC. Request test funds.'); },
    submit: buyPrediction,
    beforeSend(fresh) {
      if (state.selected?.marketPda !== marketPda || state.side !== approved.side || tradeAmount() !== amount) throw new Error('Trade details changed. Review again.');
      const result = evaluatePrediction({ mandate: mandate(), market: fresh, proposal: {
        wallet, marketPda, side: approved.side, amount, minOutRaw: approved.minRaw, quoteAtMs: approved.quoteAtMs, quoteMarketPda: approved.marketPda } });
      if (result.status !== 'ALLOW_AS_APP_CHECK') throw new Error(result.reason);
    },
    onSigned() {
      const current = mandate();
      saveTradeSession({ ...current, spent: Number((current.spent + amount).toFixed(6)) });
    },
    journalEntry: (fresh, signature, lastValidBlockHeight) => ({ signature, wallet, marketPda, marketName: fresh.name,
      side: approved.side, amount, lastValidBlockHeight, at: Date.now(), status: 'SUBMITTED' }),
  });
  void makeQuote({ quiet: true });
}

function agentSuggestion() {
  if (state.busy) return;
  if (!state.selected) return setStatus('Select market first', 'error');
  const p = state.selected.price;
  if (p >= 0.45 && p <= 0.55) {
    $('agentInsight').textContent = 'Rule-based strategy: HOLD. Both outcomes are close to 50%, so this simple rule proposes no trade.';
    return;
  }
  state.side = p < 0.45 ? 'yes' : 'no';
  renderSide();
  const price = state.side === 'yes' ? p : 1 - p;
  $('agentInsight').textContent = `Rule-based contrarian proposal: ${upper(state.side)} is the less-expensive side at ${pct(price)}. This is not an AI forecast or investment advice. You must still approve the trade.`;
  void makeQuote();
}

function chooseAmount(value, chip = null) {
  $('tradeAmount').value = value;
  document.querySelectorAll('[data-amount]').forEach(b => b.classList.toggle('chosen', b === chip));
  void makeQuote();
}

export function chooseSide(side) {
  state.side = side;
  renderSide();
  void makeQuote();
}

export function bindTradeControls() {
  $('sideYes').addEventListener('click', () => chooseSide('yes'));
  $('sideNo').addEventListener('click', () => chooseSide('no'));
  for (const id of ['tradeAmount', ...LIMIT_INPUTS]) $(id).addEventListener('change', () => makeQuote());
  document.querySelectorAll('[data-amount]').forEach(chip => chip.addEventListener('click', () => chooseAmount(chip.dataset.amount, chip)));
  $('maxAmount').addEventListener('click', async () => {
    await refreshBalance();
    const cap = Math.min(MAX_AMOUNT, getLimits().maxSingle || MAX_AMOUNT, state.walletBalance ?? 0);
    if (!(cap >= MIN_AMOUNT)) return setStatus('No test mUSDC in this wallet. Request test funds.', 'error');
    chooseAmount(String(Math.floor(cap * 10) / 10));
  });
  $('agentBtn').addEventListener('click', agentSuggestion);
  $('tradeBtn').addEventListener('click', sendTrade);
  $('refreshQuoteBtn').addEventListener('click', () => makeQuote());
  $('armBtn').addEventListener('click', () => {
    try { startTradeSession(currentWallet(), state.selected?.marketPda, getLimits()); void makeQuote(); }
    catch (error) { setStatus(error.message, 'error'); }
  });
  $('killBtn').addEventListener('click', () => {
    const session = mandate();
    if (!session || session.expiresAtMs <= Date.now()) return;
    saveTradeSession({ ...session, killed: !session.killed });
    emit('session');
    void makeQuote({ quiet: true });
    setStatus(session.killed ? 'Session resumed with the same limits.' : 'Session paused. Broadcast transactions can still settle.');
  });
  $('shareBtn').addEventListener('click', async () => {
    if (!state.selected) return setStatus('Select a market first', 'error');
    const url = new URL(location.href);
    url.searchParams.set('market', state.selected.marketPda);
    try { await navigator.clipboard.writeText(url.toString()); setStatus('Direct market challenge link copied', 'ok'); }
    catch { setStatus(`Copy this link: ${url}`, 'error'); }
  });
}
