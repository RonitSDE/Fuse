// Status lines and the SOL-for-fees check shared by every flow that signs a transaction.
import { ensureSolForFees } from '../predict-client.js';
import { $, externalLink, setTone } from './dom.js';

export const setStatus = (text, tone = '') => setTone('statusText', text, tone);

/** Errors already shown to the user (e.g. the SOL help) carry `shown` and are not repeated. */
export function failWith(report) {
  return error => { if (!error?.shown) report(error.message, 'error'); };
}
export const failStatus = failWith(setStatus);

export function showSolHelp(sol, prefix = '', statusId = 'statusText') {
  const node = $(statusId);
  node.className = 'trade-status error';
  node.textContent = `${prefix} This wallet has ${(sol.sol ?? 0).toFixed(4)} SOL and needs about 0.012 SOL for network fees. The devnet airdrop is rate-limited right now. Paste ${sol.address || 'your address'} into `.trim() + ' ';
  node.append(externalLink('https://faucet.solana.com', 'faucet.solana.com'), document.createTextNode(', then try again.'));
}

export async function requireSol(statusId = 'statusText') {
  const sol = await ensureSolForFees();
  if (sol.ok) return sol;
  showSolHelp(sol, '', statusId);
  const error = new Error('SOL_NEEDED');
  error.shown = true;
  throw error;
}
