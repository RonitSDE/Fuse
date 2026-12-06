// What the wallet holds on the selected market: sell before expiry, add liquidity, claim, and LP exit.
import { LP_EXIT_JOURNAL_KIND } from '../../../../src/predict/lp-exit.mjs';
import { refreshMarket, minForBps, exactSellQuote, sellPrediction, getOutcomeBalancesRaw, provideLiquidity,
  claimWinnings, readLpExitState, runLpExit } from '../predict-client.js';
import { $, setText, setHidden } from './dom.js';
import { format, short, upper, fromRaw } from './format.js';
import { journal, hasPendingSwap, writeJournal } from './journal.js';
import { state, currentWallet, setBusy, emit } from './state.js';
import { setStatus, requireSol } from './status.js';
import { runSwap, runConfirmedTx } from './transactions.js';
import { getLimits } from './trade.js';

const SETTLEMENT = 'ONCHAIN_CONFIRMED_NOT_COUNTED_AS_TRADE';
const sellSide = () => $('sellSide').value;
const sellAmount = () => Number($('sellAmount').value);
const isClosed = m => m.resolved || m.endTs <= Date.now() / 1000;

export async function refreshPosition() {
  const market = state.selected;
  if (!market || !currentWallet()) {
    state.held = { yes: 0, no: 0 };
    setText({ heldYes: '—', heldNo: '—', lpPositionText: market ? 'Connect a wallet to see your liquidity.' : 'Select a market to see your liquidity.' });
    setHidden({ lpWithdrawBtn: true, lpClaimBtn: true });
    return makeSellQuote();
  }
  try {
    const { state: lp, deposited } = await readLpExitState(market.marketPda);
    if (state.selected?.marketPda !== market.marketPda) return;
    state.held = { yes: lp.yes, no: lp.no };
    const shares = lp.lpShares > 0n;
    const unfinished = !shares && !lp.resolved && Math.min(lp.yes, lp.no) > 0 && journal().some(r =>
      r.kind === 'LP_WITHDRAW' && r.marketPda === market.marketPda && r.wallet === currentWallet());
    setText({
      heldYes: format(fromRaw(lp.yes)), heldNo: format(fromRaw(lp.no)),
      lpPositionText: shares ? `Your liquidity here: ${format(deposited)} mUSDC deposited.`
        : unfinished ? 'Liquidity withdrawn. Matched YES+NO pairs are still waiting to be redeemed.'
        : lp.hasLp ? (lp.resolved ? 'Your liquidity position is still open on this resolved market.' : 'Your liquidity here has been withdrawn.')
        : 'You have no liquidity on this market.',
      lpWithdrawBtn: unfinished ? 'Finish withdrawal: redeem pairs' : 'Withdraw all liquidity',
    });
    setHidden({ lpWithdrawBtn: lp.resolved || !(shares || unfinished), lpClaimBtn: !(lp.resolved && lp.hasLp) });
  } catch { setText({ heldYes: '—', heldNo: '—' }); }
  makeSellQuote();
}

function sellUnavailable(text) {
  $('sellBtn').textContent = text;
}

export function makeSellQuote() {
  state.sellQuote = null;
  $('sellBtn').disabled = true;
  setText({ sellQuoteOut: '—', sellQuoteMin: '—' });
  const side = sellSide(), amount = sellAmount(), market = state.selected;
  if (!market) return;
  if (isClosed(market)) return sellUnavailable(market.resolved ? 'Resolved, claim instead' : 'Market closed');
  if (!(state.held[side] > 0)) return sellUnavailable(`No ${upper(side)} to sell`);
  if (!Number.isFinite(amount) || amount <= 0) return sellUnavailable('Enter tokens to sell');
  try {
    const quote = exactSellQuote(market, side, amount);
    if (quote.raw > state.held[side]) throw new Error(`You hold ${format(fromRaw(state.held[side]))} ${upper(side)}`);
    quote.minRaw = minForBps(quote, getLimits().maxSlippageBps);
    const pending = hasPendingSwap(currentWallet());
    quote.allowed = !pending;
    state.sellQuote = quote;
    setText({
      sellQuoteOut: `${format(fromRaw(quote.quotedRaw))} mUSDC`,
      sellQuoteMin: `${fromRaw(quote.minRaw).toLocaleString('en-US', { maximumFractionDigits: 6 })} mUSDC`,
      sellBtn: pending ? 'Previous swap awaiting finality' : `Sell ${format(amount)} ${upper(side)}`,
    });
    $('sellBtn').disabled = state.busy || !quote.allowed;
  } catch (error) { sellUnavailable(error.message); }
}

async function sendSell() {
  if (!state.selected || !state.sellQuote?.allowed) return;
  const approved = { ...state.sellQuote }, wallet = currentWallet(), marketPda = state.selected.marketPda;
  const tokens = fromRaw(approved.raw);
  const signature = await runSwap({
    action: 'sell', approved, amount: tokens,
    expiredText: 'Sell quote expired. Review it again.',
    preparingText: 'Preparing your approved Devnet sell…',
    successText: 'Sell broadcast. Check its receipt below.',
    requote: fresh => exactSellQuote(fresh, approved.side, tokens),
    async checkFunds(fresh) {
      const balances = await getOutcomeBalancesRaw(fresh);
      if (balances[approved.side] < approved.raw) throw new Error(`You no longer hold ${format(tokens)} ${upper(approved.side)}`);
    },
    submit: sellPrediction,
    beforeSend(fresh) {
      if (state.selected?.marketPda !== marketPda || sellSide() !== approved.side || sellAmount() !== tokens) throw new Error('Sell details changed. Review again.');
      if (isClosed(fresh)) throw new Error('Market has closed');
    },
    journalEntry: (fresh, sig, lastValidBlockHeight) => ({ signature: sig, wallet, marketPda, marketName: fresh.name, side: approved.side,
      action: 'sell', amount: tokens, minUsdc: fromRaw(approved.minRaw), lastValidBlockHeight, at: Date.now(), status: 'SUBMITTED' }),
  });
  if (signature) $('sellAmount').value = '';
  void refreshPosition();
}

function addLiquidity() {
  return runConfirmedTx({
    async prepare() {
      if (!state.selected || !currentWallet()) throw new Error('Select market and create test wallet first');
      const market = await refreshMarket(state.selected.marketPda);
      if (isClosed(market)) throw new Error('Market has closed');
      const amount = Number($('lpAmount').value);
      if (!Number.isFinite(amount) || amount < 1 || amount > 100) throw new Error('LP deposit must be 1–100 mUSDC');
      return { market, amount };
    },
    confirmText: ({ amount }) => `Provide ${amount} mock-USDC of LP liquidity to this PREDICT market? Liquidity providers face economic risk. This is NOT a trade.`,
    sendingText: 'Submitting real pm-AMM liquidity deposit…',
    send: ({ market, amount }) => provideLiquidity(market, amount),
    journalEntry: ({ market, amount }, signature) => ({ signature, wallet: currentWallet(), kind: 'LP_DEPOSIT', amount, side: 'LP', marketPda: market.marketPda, status: SETTLEMENT }),
    successText: (_, signature) => `LP deposit confirmed on devnet: ${short(signature)}`,
  });
}

export function claimMarketWinnings() {
  return runConfirmedTx({
    async prepare() {
      const address = $('claimMarketPda').value.trim();
      if (!address || !currentWallet()) throw new Error('Enter resolved market PDA and create wallet');
      const market = await refreshMarket(address);
      if (!market.resolved) throw new Error('This market is not resolved yet');
      return { market, address };
    },
    confirmText: 'Claim winning PREDICT tokens for this market?',
    sendingText: 'Claiming winnings…',
    send: ({ market }) => claimWinnings(market),
    journalEntry: ({ address }, signature) => ({ signature, wallet: currentWallet(), kind: 'CLAIM', amount: 0, side: 'CLAIM', marketPda: address, status: SETTLEMENT }),
    successText: (_, signature) => `Claim confirmed: ${short(signature)}`,
  });
}

const LP_STEP_DONE = { claimCommitter: 'LP allocation claimed', withdrawLiquidity: 'liquidity withdrawn',
  redeemPair: 'YES+NO pairs redeemed', claimLpResiduals: 'pool share claimed', claimWinnings: 'winnings paid in mUSDC' };
const LP_STEP_NAME = { claimCommitter: 'claim LP allocation', withdrawLiquidity: 'withdraw liquidity', redeemPair: 'redeem YES+NO pairs',
  claimLpResiduals: 'claim pool share', claimWinnings: 'redeem winnings' };

/**
 * Shared LP exit for the market panel and the vault view. Each confirmed transaction is journaled the
 * moment it lands, so a later failure loses nothing and a second click resumes from chain state.
 */
export async function lpExit({ marketPda, vaultPda = null, report = setStatus }) {
  if (state.busy) return;
  const wallet = currentWallet();
  try {
    if (!wallet) throw new Error('Create your devnet test wallet first');
    const { market, state: lp } = await readLpExitState(marketPda, vaultPda, wallet);
    const resolved = lp.resolved;
    if (!confirm(resolved
      ? 'Claim your LP payout? Fuse claims your vault allocation if needed, mints your pool share, then redeems the winning side to mUSDC. Each step asks for a signature.'
      : 'Withdraw all of your liquidity from this market? You get YES and NO tokens back; matched pairs are redeemed to mUSDC straight away. A one-sided remainder stays in your wallet as a position you can sell or hold.')) return;
    setBusy(true);
    await requireSol();
    report(resolved ? 'Claiming your LP payout…' : 'Withdrawing liquidity from the pm-AMM…');
    const run = await runLpExit(marketPda, { vaultPda, owner: wallet, onStep(done) {
      writeJournal({ signature: done.signature, wallet, kind: LP_EXIT_JOURNAL_KIND[done.step], amount: fromRaw(done.amountRaw),
        side: 'LP', marketPda, marketName: market.name, at: Date.now(), status: SETTLEMENT });
      report(`Saved: ${LP_STEP_DONE[done.step]} (${short(done.signature)}). Continuing…`);
    } });
    if (!run.completed.length) return report(resolved ? 'Nothing left to claim for this wallet.' : 'Nothing left to withdraw.');
    const after = run.state;
    const left = after && !after.resolved
      ? [after.yes > 0 && `${format(fromRaw(after.yes))} YES`, after.no > 0 && `${format(fromRaw(after.no))} NO`].filter(Boolean).join(' and ') : '';
    const redeemed = fromRaw(run.completed.filter(x => x.step === 'redeemPair').reduce((n, x) => n + x.amountRaw, 0));
    report(resolved ? 'LP payout claimed. Receipts are in your journal.'
      : `Liquidity withdrawn${redeemed ? `; ${format(redeemed)} mUSDC back in your wallet` : ''}${left ? `; ${left} kept as a position you can sell` : ''}.`, 'ok');
  } catch (error) {
    if (error?.shown) return;
    const saved = error?.completed?.length ? `Saved ${error.completed.map(x => LP_STEP_DONE[x.step]).join(', ')}. ` : '';
    const step = LP_STEP_NAME[error?.failedStep];
    report(`${saved}${step ? `Stopped at "${step}": ` : ''}${error.message}${saved ? ' Click the same button to resume.' : ''}`, 'error');
  } finally {
    setBusy(false);
    emit('position-changed');
  }
}

const exitSelectedMarket = () => state.selected && lpExit({ marketPda: state.selected.marketPda });

export function bindPositionControls() {
  $('sellBtn').addEventListener('click', sendSell);
  $('sellSide').addEventListener('change', makeSellQuote);
  $('sellAmount').addEventListener('input', makeSellQuote);
  $('sellMax').addEventListener('click', () => {
    const held = state.held[sellSide()] || 0;
    $('sellAmount').value = held >= 100_000 ? String(Math.floor(held / 1e4) / 100) : '';
    makeSellQuote();
  });
  $('refreshPositionBtn').addEventListener('click', () => refreshPosition());
  $('lpBtn').addEventListener('click', addLiquidity);
  $('lpWithdrawBtn').addEventListener('click', exitSelectedMarket);
  $('lpClaimBtn').addEventListener('click', exitSelectedMarket);
  $('claimBtn').addEventListener('click', claimMarketWinnings);
}
