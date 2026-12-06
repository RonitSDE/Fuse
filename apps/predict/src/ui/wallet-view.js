// Wallet menu in the header, test-wallet creation and funding, and the mUSDC balance.
import { getWallet, hasLegacyWallet, availableWallets, connectWallet, disconnectWallet, ensureWallet,
  faucet, getMusdcBalance, ensureSolForFees } from '../predict-client.js';
import { $, el, setText, setHidden } from './dom.js';
import { format, short } from './format.js';
import { state, currentWallet, emit, setBusy } from './state.js';
import { setStatus, showSolHelp } from './status.js';

export async function refreshBalance() {
  if (!currentWallet()) {
    state.walletBalance = null;
    $('walletBalance').textContent = 'Balance —';
  } else {
    try {
      state.walletBalance = await getMusdcBalance();
      $('walletBalance').textContent = `Balance ${format(state.walletBalance)} mUSDC`;
    } catch { $('walletBalance').textContent = 'Balance unavailable'; }
  }
  emit('balance', state.walletBalance);
}

function walletOption(option) {
  const note = option.installed ? 'Detected' : 'Not installed · opens download';
  return el('button', { className: 'wallet-option', type: 'button', role: 'menuitem', dataset: { wallet: option.id } },
    el('span', { className: 'wallet-ic' }, option.label[0]),
    el('span', {}, el('b', {}, option.label), el('small', {}, note)));
}

export function renderWallet() {
  const w = getWallet();
  const address = w?.publicKey.toBase58() || null;
  const external = w?.kind === 'external';
  const name = external ? w.label : 'Test wallet';
  setText({
    walletLine: !address ? 'No wallet connected' : external ? `${w.label} ${short(address)} · Connected` : `Test wallet ${short(address)} · Saved in this browser`,
    fundBtn: address ? 'Request test funds' : 'Create and fund test wallet',
    walletPanelTitle: address ? 'Switch to a wallet app' : 'Connect a Solana wallet',
  });
  renderWalletButton(address, name);
  // Connected: the account card replaces the wallet list. A test wallet has no disconnect,
  // so it still offers wallet apps under a "switch" title.
  setHidden({
    restoreWalletBtn: Boolean(address) || !hasLegacyWallet(),
    walletDisconnect: !external, walletBurner: Boolean(address), walletAccount: !address,
    walletOptions: external, walletPanelTitle: external, walletPanelNote: external,
  });
  if (address) {
    setText({
      walletAccountIc: external ? w.label[0] : '⚡', walletAccountName: name,
      walletAccountState: external ? 'Connected · Devnet' : 'Saved in this browser · Devnet', walletAddress: address,
    });
    $('walletAddress').title = address;
    $('walletExplorer').href = `https://explorer.solana.com/address/${address}?cluster=devnet`;
  }
  if (!external) $('walletOptions').replaceChildren(...availableWallets().map(walletOption));
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A stable hue per address, so each wallet keeps its own avatar colour. */
function addressHue(address) {
  let hash = 0;
  for (const ch of address) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 360;
}

function profileIcon(address) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const head = document.createElementNS(SVG_NS, 'circle');
  Object.entries({ cx: 12, cy: 9, r: 4 }).forEach(([k, v]) => head.setAttribute(k, v));
  const body = document.createElementNS(SVG_NS, 'path');
  body.setAttribute('d', 'M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7');
  svg.append(head, body);
  const avatar = el('span', { className: 'profile-avatar' }, svg);
  avatar.style.setProperty('--avatar-hue', addressHue(address));
  return avatar;
}

/** Header button: "Connect wallet" text, or a profile icon once a wallet is connected. */
function renderWalletButton(address, name) {
  const button = $('walletBtn');
  button.classList.toggle('connected', Boolean(address));
  if (!address) {
    button.replaceChildren('Connect wallet');
    button.removeAttribute('aria-label');
    button.removeAttribute('title');
    return;
  }
  const label = `${name} ${short(address)}, open account menu`;
  button.replaceChildren(profileIcon(address));
  button.setAttribute('aria-label', label);
  button.title = `${name} · ${short(address)}`;
}

let copyTimer;
async function copyWalletAddress() {
  const address = currentWallet();
  if (!address) return;
  const button = $('walletCopy');
  try { await navigator.clipboard.writeText(address); button.textContent = 'Copied ✓'; button.dataset.done = 'true'; }
  catch { getSelection().selectAllChildren($('walletAddress')); button.textContent = 'Press ⌘C'; }
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { button.textContent = 'Copy'; delete button.dataset.done; }, 1600);
}

function toggleWalletPanel(open = $('walletPanel').hidden) {
  $('walletPanel').hidden = !open;
  $('walletBtn').setAttribute('aria-expanded', String(open));
  if (open) renderWallet();
}

async function chooseWallet(id) {
  if (state.busy) return;
  toggleWalletPanel(false);
  try {
    setStatus(`Waiting for ${id[0].toUpperCase() + id.slice(1)} approval…`);
    const w = await connectWallet(id);
    setStatus(`${w.label} connected: ${short(w.publicKey.toBase58())}. Make sure it is set to Devnet.`, 'ok');
  } catch (error) { setStatus(error.message, 'error'); }
}

/** Create (or restore) the browser test wallet and drip it test SOL and mUSDC. */
export async function createAndFund({ restore = false, report = setStatus, statusId = 'statusText' } = {}) {
  if (state.busy) return;
  if (!currentWallet() && !confirm('Create a Devnet test wallet saved in this browser? It holds test funds only and comes back when you return. Clearing browser data removes it.')) return;
  setBusy(true);
  try {
    ensureWallet({ restore });
    renderWallet();
    if (restore) return report('Test wallet ready.', 'ok');
    report('Requesting test SOL and mUSDC from PREDICT…');
    let result = null, faucetError = null;
    try { result = await faucet(); } catch (error) { faucetError = error; }
    const balance = await getMusdcBalance();
    // The PREDICT faucet may skip its SOL drip (reserve low or per-IP cap). Fees still need SOL.
    if (!result?.sol) report('Checking SOL for network fees…');
    const sol = await ensureSolForFees();
    if (!sol.ok) return showSolHelp(sol, `Wallet has ${format(balance)} mUSDC.`, statusId);
    if (faucetError && !(balance > 0)) throw faucetError;
    const receipt = result?.signature ? ` Funding receipt ${short(result.signature)}.` : '';
    report(`Wallet ready: ${format(balance)} mUSDC and ${sol.sol.toFixed(3)} SOL for fees.${receipt}`, 'ok');
  } catch (error) {
    report(error.message, 'error');
  } finally {
    setBusy(false);
    emit('funded');
  }
}

export function bindWalletControls() {
  $('walletBtn').addEventListener('click', e => { e.stopPropagation(); toggleWalletPanel(); });
  $('walletPanel').addEventListener('click', e => {
    e.stopPropagation();
    const option = e.target.closest('[data-wallet]');
    if (option) chooseWallet(option.dataset.wallet);
  });
  $('walletBurner').addEventListener('click', () => { toggleWalletPanel(false); createAndFund(); });
  $('walletCopy').addEventListener('click', copyWalletAddress);
  $('walletDisconnect').addEventListener('click', async () => {
    toggleWalletPanel(false);
    await disconnectWallet();
    setStatus('Wallet disconnected.');
  });
  document.addEventListener('click', () => toggleWalletPanel(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleWalletPanel(false); });
  $('fundBtn').addEventListener('click', () => createAndFund());
  $('restoreWalletBtn').addEventListener('click', () => createAndFund({ restore: true }));
}
