// The two ways this page signs a transaction, written once:
//   runSwap         buy or sell outcome tokens, with the trade lock, quote re-check and finality tracking
//   runConfirmedTx  a one-shot instruction (LP deposit, claim, vault commit/claim) confirmed then journaled
import { recheckBeforeBroadcast } from '../../../../src/predict/policy.mjs';
import { refreshMarket, waitForConfirmation, explorer } from '../predict-client.js';
import { withTradeLock } from '../trade-session.js';
import { $, externalLink } from './dom.js';
import { short } from './format.js';
import { writeJournal, hasPendingSwap } from './journal.js';
import { state, currentWallet, mandate, setBusy, emit } from './state.js';
import { setStatus, failWith, requireSol } from './status.js';

const QUOTE_TTL_MS = 15_000;

function showReceiptLink(signature) {
  $('lastReceipt').replaceChildren(externalLink(explorer(signature), 'View transaction on Solscan'));
}

/**
 * @param {object} o
 * @param {'buy'|'sell'} o.action
 * @param {object} o.approved     the quote the user approved ({ side, raw, minRaw, quoteAtMs, ... })
 * @param {number} o.amount       mUSDC for a buy, tokens for a sell
 * @param {(market) => object} o.requote   fresh quote against the latest market
 * @param {(market) => Promise<void>} o.checkFunds   throws when the wallet can no longer cover it
 * @param {(market, approved, raw, minRaw, hooks) => Promise} o.submit   SDK call
 * @param {(market) => void} o.beforeSend   throws if the form changed since approval
 * @param {(market, signature, lastValidBlockHeight) => object} o.journalEntry
 * @param {(signature) => void} [o.onSigned]
 * @param {string} o.expiredText, o.preparingText, o.successText
 */
export async function runSwap(o) {
  if (state.busy) return;
  const wallet = currentWallet();
  const marketPda = state.selected.marketPda;
  let signature;
  setBusy(true);
  try {
    await withTradeLock(wallet, async () => {
      if (hasPendingSwap(wallet)) throw new Error('Check the existing swap receipt before starting a new trade');
      if (Date.now() - o.approved.quoteAtMs > QUOTE_TTL_MS) throw new Error(o.expiredText);
      const fresh = await refreshMarket(marketPda);
      if (o.requote(fresh).quotedRaw < o.approved.minRaw) throw new Error('Price moved. Review the updated minimum before approving.');
      await o.checkFunds(fresh);
      await requireSol();
      setStatus(o.preparingText);
      await o.submit(fresh, o.approved.side, o.approved.raw, o.approved.minRaw, {
        beforeSend: () => o.beforeSend(fresh),
        beforeBroadcast(signer) {
          const check = recheckBeforeBroadcast({ action: o.action, mandate: mandate(), wallet, activeWallet: currentWallet(),
            signer, marketPda, amount: o.amount, market: fresh });
          if (!check.ok) throw new Error(check.reason);
        },
        onSigned(signed, lastValidBlockHeight) {
          o.onSigned?.(signed);
          writeJournal(o.journalEntry(fresh, signed, lastValidBlockHeight));
          signature = signed;
          showReceiptLink(signed);
        },
      });
    });
    setStatus(o.successText, 'ok');
  } catch (error) {
    if (signature) setStatus('Broadcast status is uncertain. Fuse will check the saved signature.', 'error');
    else failWith(setStatus)(error);
  } finally {
    setBusy(false);
    if (signature) emit('swap-signed', signature);
  }
  return signature;
}

/**
 * @param {object} o
 * @param {() => Promise<object>} o.prepare   validates and returns context; throw to stop
 * @param {string | ((ctx) => string)} o.confirmText
 * @param {(ctx) => Promise<string>} o.send   returns the signature
 * @param {(ctx, signature) => object} o.journalEntry
 * @param {(ctx, signature) => string} o.successText
 * @param {string} o.sendingText
 * @param {boolean} [o.needsSol=true]
 * @param {(text, tone) => void} [o.report=setStatus]
 */
export async function runConfirmedTx(o) {
  if (state.busy) return;
  const report = o.report ?? setStatus;
  setBusy(true);
  try {
    const ctx = await o.prepare();
    const question = typeof o.confirmText === 'function' ? o.confirmText(ctx) : o.confirmText;
    if (!confirm(question)) return;
    if (o.needsSol !== false) await requireSol();
    report(o.sendingText);
    const signature = await o.send(ctx);
    await waitForConfirmation(signature);
    writeJournal({ at: Date.now(), ...o.journalEntry(ctx, signature) });
    report(o.successText(ctx, signature), 'ok');
    return signature;
  } catch (error) {
    failWith(report)(error);
  } finally {
    setBusy(false);
    emit('position-changed');
  }
}

export const confirmedLabel = (what, signature) => `${what}: ${short(signature)}`;
