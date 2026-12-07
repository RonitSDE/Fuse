// Composition root: subscribes feature modules to each other through the bus, binds controls, and
// starts the refresh loops. Feature modules never import this file.
import { restoreWallet, onWalletChange } from '../predict-client.js';
import { $ } from './dom.js';
import { JOURNAL_KEY } from './journal.js';
import { state, on } from './state.js';
import { bindMarketControls, loadMarkets, refreshSlot, renderDecay, renderLive, renderMarkets } from './markets.js';
import { loadStandings } from './standings.js';
import { bindWalletControls, refreshBalance, renderWallet } from './wallet-view.js';
import { bindTradeControls, makeQuote, markQuoteExpired, renderSession, renderTradeHeader } from './trade.js';
import { bindPositionControls, refreshPosition } from './position.js';
import { loadStats, reconcileReceipts, renderJournal } from './receipts.js';
import { bindVaultControls, loadLifecycleProof, loadVaults, renderVaultSelected } from './vaults.js';
import { recordPrice, renderPriceChart, tickPriceChart } from './price-chart.js';
import { bootEvent, renderEvent, renderEventClock, scheduleEventPoll } from './event-page.js';

const BUSY_CONTROLS = ['vaultLpPayoutBtn', 'sellBtn', 'lpWithdrawBtn', 'lpClaimBtn', 'tradeBtn', 'walletBtn', 'fundBtn', 'lpBtn', 'claimBtn',
  'refreshMarkets', 'refreshVaults', 'vaultCommitBtn', 'vaultClaimBtn', 'vaultRefundBtn', 'restoreWalletBtn', 'refreshQuoteBtn'];
const quietQuote = () => void makeQuote({ quiet: true });

on('busy', busy => {
  for (const id of BUSY_CONTROLS) $(id).disabled = busy;
  document.body.classList.toggle('is-busy', busy);
  renderSession();
  renderVaultSelected();
  if (busy) return;
  $('tradeBtn').disabled = !state.quote?.allowed;
  $('sellBtn').disabled = !state.sellQuote?.allowed;
  void refreshBalance();
});

on('market', () => {
  renderMarkets();
  renderTradeHeader();
  renderDecay();
  renderLive();
  recordPrice(state.selected);
  renderPriceChart();
  void refreshPosition();
  void loadStandings();
  renderEvent();
  void makeQuote();
});
on('market-refreshed', renderLive);
on('journal', () => { renderJournal(); renderEvent(); });
on('balance', renderEvent);
on('vaults', renderEvent);
on('session', renderVaultSelected);
on('funded', quietQuote);
on('swap-signed', () => void reconcileReceipts());
on('receipt-settled', quietQuote);
on('receipt-finalized', () => { void loadStats(); void loadStandings(); });
on('position-changed', () => { void refreshPosition(); void refreshBalance(); });

onWalletChange(() => {
  void refreshBalance();
  void refreshPosition();
  void loadStandings();
  renderWallet();
  renderJournal();
  renderVaultSelected();
  quietQuote();
});

window.addEventListener('storage', event => {
  if (event.key?.startsWith('kult-fuse-trade-session-v3:') || event.key === JOURNAL_KEY) { renderJournal(); quietQuote(); }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - state.lastRefreshAt > 45_000) loadMarkets({ quiet: true });
});

bindWalletControls();
bindMarketControls();
bindTradeControls();
bindPositionControls();
bindVaultControls();

renderWallet();
renderSession();
renderJournal();
void restoreWallet().then(refreshBalance);
void refreshSlot();
void loadStats();
void reconcileReceipts();
void loadLifecycleProof();
void bootEvent().finally(() => { void loadMarkets(); void loadVaults().then(scheduleEventPoll); });

const every = (ms, fn) => setInterval(() => { if (!document.hidden) fn(); }, ms);
every(15_000, refreshSlot);
// The live chart: a fresh onchain read of the selected market's YES price.
every(15_000, async () => { if (await tickPriceChart()) { renderLive(); renderTradeHeader(); } });
every(15_000, () => { if (state.activeEvent) renderEventClock(); });
every(3_000, () => { void reconcileReceipts(); markQuoteExpired(); });
// Prices, volume and the next-to-close card come from a full market re-read each minute.
every(60_000, () => { if (!state.busy) void loadMarkets({ quiet: true }); });
every(30_000, () => {
  if (state.busy) return;
  renderMarkets();
  renderLive();
  void loadStats();
  if (state.selected) quietQuote();
  void loadVaults({ quiet: true });
  void loadStandings();
  renderEvent();
});
