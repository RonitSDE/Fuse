// Commitment vaults: the list, the market lifecycle, backing a vault, and vault claims/refunds.
import { vaultStatus, vaultOdds } from '../../../../src/predict/vault.mjs';
import { refreshMarket, fetchVaults, commitToVault, refundVaultCommit, claimVaultLp, getMusdcBalance, explorer } from '../predict-client.js';
import { $, el, externalLink, setText, setHidden, setWidth, renderToggle, setTone } from './dom.js';
import { format, short, solscanAccount, winningSideOf, upper } from './format.js';
import { isOpen, lifecycleStage } from './market-rules.js';
import { state, currentWallet, mandate, emit } from './state.js';
import { runConfirmedTx } from './transactions.js';
import { createAndFund } from './wallet-view.js';
import { lpExit } from './position.js';

const VAULT_SIDES = [['vaultSideYes', 'yes'], ['vaultSideNo', 'no']];
const STEPS = ['lifeCommit', 'lifeLaunch', 'lifeTrade', 'lifeResolve'];
const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;

export const vaultMessage = (text, failed = false) => setTone('vaultStatus', text, failed ? 'error' : '');
const vaultReport = (text, tone) => vaultMessage(text, tone === 'error');
const canCommit = v => !!v && vaultStatus(v).canCommit;

export function vaultLink(vault, hash = 'vaults') {
  const url = new URL('/', location.href);
  url.searchParams.set('vault', vault.vaultPda);
  if (vault.launched && vault.market) url.searchParams.set('market', vault.market);
  url.hash = hash;
  return url;
}

function renderLifecycleProof(vault) {
  const proof = state.lifecycleProof;
  const box = $('lifecycleProof');
  box.hidden = !vault || proof?.vaultPda !== vault.vaultPda;
  box.replaceChildren();
  if (box.hidden) return;
  box.append(externalLink('/api/predict/lifecycle', 'Finalized proof pack', 'mini-link'),
    ...(proof.receipts ?? []).filter(r => SIGNATURE.test(r.signature)).map(r => externalLink(explorer(r.signature), r.label, 'mini-link')));
}

function lifecycleStatusText(stage, vault, market) {
  return [
    'Accepting liquidity commitments',
    vault.launched ? 'Launched · loading market' : vault.yesTotal + vault.noTotal >= vault.minTotal ? 'Funding target met · awaiting launch' : 'Commit window closed',
    'Trading on PREDICT',
    market?.resolved ? 'Resolved on PREDICT' : 'Trading closed · awaiting resolution',
  ][stage];
}

export function renderLifecycle() {
  const vault = state.selectedVault;
  const market = state.linkedMarket?.marketPda === vault?.market ? state.linkedMarket : null;
  const stage = lifecycleStage(vault, market, canCommit(vault));
  $('lifecycleActions').hidden = !vault;
  renderLifecycleProof(vault);
  STEPS.forEach((id, index) => {
    $(id).dataset.state = index < stage ? 'complete' : '';
    if (index === stage) $(id).setAttribute('aria-current', 'step'); else $(id).removeAttribute('aria-current');
  });
  const backing = vault && vaultOdds(vault);
  const outcome = winningSideOf(market);
  setText({
    lifeFundedYes: backing ? `${format(backing.yesPct, 1)}%` : '—',
    lifeOpeningYes: Number.isFinite(market?.openingPriceBps) ? `${format(market.openingPriceBps / 100, 2)}%` : 'Awaiting launch',
    lifeLiveLabel: market?.resolved ? 'Resolved outcome' : market && !isOpen(market) ? 'Closing YES price' : 'Current YES price',
    lifeLiveYes: market?.resolved ? (outcome ? upper(outcome) : 'Resolved') : Number.isFinite(market?.price) ? `${format(market.price * 100, 1)}%` : '—',
    lifeMarket: stage === 2 ? 'Trade this market' : 'See market and standings',
  });
  const payoutHidden = !(vault?.launched && market?.resolved);
  setHidden({ lifecycleMetrics: !vault, lifeMarket: !market, lifeClaim: !market?.resolved, vaultLpPayoutBtn: payoutHidden, vaultLpPayoutNote: payoutHidden });
  if (!vault) { $('lifecycleStatus').textContent = 'Choose a commitment vault'; return; }
  $('vaultExplorer').href = solscanAccount(vault.vaultPda);
  $('lifeMarket').href = vaultLink(vault, 'markets');
  $('lifecycleStatus').textContent = lifecycleStatusText(stage, vault, market);
}

function vaultRow(v) {
  const chosen = state.selectedVault?.vaultPda === v.vaultPda;
  const label = v.launched ? 'Launched' : canCommit(v) ? 'Funding' : 'Closed';
  return el('button', { type: 'button', className: `vault-row${chosen ? ' selected' : ''}`, 'aria-pressed': String(chosen), dataset: { vault: v.vaultPda } },
    el('span', {}, el('b', {}, v.name), el('small', {}, `${format(v.yesTotal + v.noTotal)} / ${format(v.minTotal)} mUSDC committed`)),
    el('span', { className: `pct ${label.toLowerCase()}` }, label));
}

export function renderVaults() {
  const open = state.vaults.filter(canCommit).length;
  setText({ vaultCount: `${open} open · ${state.vaults.length} shown`, chipVaults: format(open, 0) });
  const list = $('vaultList');
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.vault : null;
  list.replaceChildren(...(state.vaults.length ? state.vaults.map(vaultRow) : [el('p', { className: 'empty' }, 'No PREDICT commitment vaults are available.')]));
  if (focused) list.querySelector(`[data-vault="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  renderVaultSelected();
}

function commitButtonText(v, allow) {
  if (allow) return 'Commit real test liquidity';
  if (!v) return 'Choose an open vault';
  if (!currentWallet()) return 'Start your test wallet first';
  return mandate()?.killed ? 'Session paused · no commitments' : 'Commitment unavailable';
}

export function renderVaultSelected() {
  renderLifecycle();
  const v = state.selectedVault;
  const odds = v ? vaultOdds(v) : null;
  const funding = canCommit(v);
  const allow = funding && !!currentWallet() && !mandate()?.killed;
  setText({
    vaultQuestion: v?.name || 'Choose a commitment vault',
    vaultYes: v ? `${format(v.yesTotal)} mUSDC` : '—', vaultNo: v ? `${format(v.noTotal)} mUSDC` : '—',
    vaultTarget: v ? `${format(v.minTotal)} mUSDC` : '—', vaultDeadline: v ? new Date(v.commitEndTs * 1000).toLocaleString() : '—',
    vaultCrowdPrice: odds ? `Crowd commitments: ${odds.yesPct.toFixed(1)}% YES / ${odds.noPct.toFixed(1)}% NO. This is funding distribution, not a quoted trading price.`
      : 'No market-forming commitments yet. A launched market will have a separate actual pm-AMM trading price.',
    vaultFundBtn: currentWallet() ? 'Request test funds' : 'Create and fund test wallet',
    vaultCommitBtn: commitButtonText(v, allow),
  });
  setWidth('vaultMeterFill', v?.minTotal > 0 ? (100 * (v.yesTotal + v.noTotal)) / v.minTotal : 0);
  if (v && !$('vaultClaimPda').value) $('vaultClaimPda').value = v.vaultPda;
  if (v?.launched && !$('vaultClaimMarketPda').value) $('vaultClaimMarketPda').value = v.market;
  $('vaultFundBtn').hidden = !funding;
  $('vaultFundBtn').disabled = state.busy;
  $('vaultCommitBtn').disabled = state.busy || !allow;
  renderToggle(VAULT_SIDES, state.vaultSide);
}

let lifecycleRequest = 0;
async function loadLinkedMarket() {
  const current = ++lifecycleRequest;
  const vault = state.selectedVault;
  let market = null;
  if (vault?.launched && vault.market) { try { market = await refreshMarket(vault.market); } catch { /* shown as not loaded */ } }
  if (current !== lifecycleRequest) return;
  state.linkedMarket = market;
  renderLifecycle();
}

export async function loadLifecycleProof() {
  try {
    const response = await fetch('/api/predict/lifecycle', { signal: AbortSignal.timeout(6500) });
    if (response.ok) state.lifecycleProof = await response.json();
  } catch { /* the vault and market stay readable from Devnet before a proof pack is published */ }
  renderLifecycle();
}

let loading = false;
export async function loadVaults({ quiet = false } = {}) {
  if (loading) return;
  loading = true;
  try {
    state.vaults = await fetchVaults();
    const wanted = state.selectedVault?.vaultPda || new URLSearchParams(location.search).get('vault');
    state.selectedVault = state.vaults.find(v => v.vaultPda === wanted) || state.vaults[0] || null;
    renderVaults();
    emit('vaults'); // a launch shows up here first; the event page reacts without waiting for the 30 s tick
    await loadLinkedMarket();
  } catch {
    $('vaultCount').textContent = 'RPC unavailable';
    if (!quiet) vaultMessage('Vaults temporarily unavailable. Refresh to retry.', true);
  } finally {
    loading = false;
  }
}

export function selectVault(vault, side = state.vaultSide) {
  state.selectedVault = vault;
  state.vaultSide = side;
  renderVaults();
  void loadLinkedMarket();
}

async function commit() {
  const signature = await runConfirmedTx({
    report: vaultReport, needsSol: false,
    async prepare() {
      const v = state.selectedVault, amount = Number($('vaultAmount').value), wallet = currentWallet(), side = state.vaultSide;
      if (!canCommit(v)) throw new Error('Select an open onchain vault');
      if (!wallet) throw new Error('Create your devnet wallet first');
      if (mandate()?.killed) throw new Error('This browser session is paused');
      if (!Number.isFinite(amount) || amount < 1 || amount > 20) throw new Error('Vault commitment must be 1–20 mUSDC');
      if (amount > await getMusdcBalance()) throw new Error('Insufficient devnet mUSDC; claim test funds first');
      return { v, amount, wallet, side };
    },
    confirmText: ({ amount, side }) => `Commit ${amount} MOCK mUSDC to the ${upper(side)} LP side of this onchain PREDICT vault? This funds future liquidity; it is not a YES/NO position. LPs can lose value.`,
    sendingText: 'Submitting real PREDICT Commitment Vault instruction…',
    async send({ v, side, amount }) {
      const latest = (await fetchVaults()).find(x => x.vaultPda === v.vaultPda);
      if (!canCommit(latest)) throw new Error('Vault is no longer open');
      if (mandate()?.killed || state.selectedVault?.vaultPda !== v.vaultPda) throw new Error('Review the active vault and session again');
      return commitToVault(v.vaultPda, side, amount);
    },
    journalEntry: ({ v, side, amount, wallet }, sig) => ({ signature: sig, kind: 'VAULT_COMMIT', side, amount, wallet, marketPda: v.vaultPda, status: 'ONCHAIN_CONFIRMED_NOT_SWAP' }),
    successText: (_, sig) => `Real vault commitment confirmed: ${short(sig)}. Not counted as swap volume.`,
  });
  if (signature) await loadVaults();
  renderVaultSelected();
}

function claimOrRefund(refund) {
  return runConfirmedTx({
    report: vaultReport, needsSol: false,
    async prepare() {
      if (!currentWallet()) throw new Error('Create your devnet test wallet first');
      const vaultPda = $('vaultClaimPda').value.trim(), marketPda = $('vaultClaimMarketPda').value.trim();
      if (!vaultPda || (!refund && !marketPda)) throw new Error('Vault PDA and launched market PDA required for LP claim; refund needs vault PDA');
      return { vaultPda, marketPda };
    },
    confirmText: refund ? 'Request refund ONLY if PREDICT onchain rules permit?' : 'Claim your onchain commitment LP allocation?',
    sendingText: 'Submitting PREDICT vault settlement instruction…',
    send: ({ vaultPda, marketPda }) => (refund ? refundVaultCommit(vaultPda) : claimVaultLp(vaultPda, marketPda)),
    journalEntry: (_, sig) => ({ signature: sig, wallet: currentWallet(), kind: refund ? 'VAULT_REFUND' : 'LP_ALLOCATION_CLAIM', amount: 0, status: 'ONCHAIN_CONFIRMED_NOT_SWAP' }),
    successText: (_, sig) => `Onchain transaction confirmed: ${short(sig)}`,
  });
}

function lpPayout() {
  const v = state.selectedVault;
  if (!v?.launched || !v.market) return vaultMessage('This vault has not launched a market yet.', true);
  return lpExit({ marketPda: v.market, vaultPda: v.vaultPda, report: vaultReport });
}

export function bindVaultControls() {
  $('vaultList').addEventListener('click', e => {
    const row = e.target.closest('[data-vault]');
    if (!row) return;
    selectVault(state.vaults.find(v => v.vaultPda === row.dataset.vault));
    $('vaultList').querySelector('[aria-pressed="true"]')?.focus();
  });
  $('vaultSideYes').addEventListener('click', () => { state.vaultSide = 'yes'; renderVaultSelected(); });
  $('vaultSideNo').addEventListener('click', () => { state.vaultSide = 'no'; renderVaultSelected(); });
  $('vaultCommitBtn').addEventListener('click', commit);
  $('vaultClaimBtn').addEventListener('click', () => claimOrRefund(false));
  $('vaultRefundBtn').addEventListener('click', () => claimOrRefund(true));
  $('vaultLpPayoutBtn').addEventListener('click', lpPayout);
  $('vaultFundBtn').addEventListener('click', () => createAndFund({ report: vaultReport, statusId: 'vaultStatus' }));
  $('refreshVaults').addEventListener('click', () => loadVaults());
  $('lifeClaim').addEventListener('click', () => { $('claimMarketPda').value = state.linkedMarket.marketPda; });
  $('shareVault').addEventListener('click', async () => {
    if (!state.selectedVault) return;
    const link = vaultLink(state.selectedVault).href;
    try { await navigator.clipboard.writeText(link); vaultMessage('Vault link copied.'); } catch { vaultMessage(link); }
  });
}
