// Hosted event page (?event=<slug>). One link for a live audience: get test funds → make a call →
// see the finalized receipt, with the rule, the official result source and the leaders on the same
// screen. It drives the existing trade, vault and claim flows; nothing here signs or sends by itself.
import QRCode from 'qrcode';
import { vaultOdds } from '../../../../src/predict/vault.mjs';
import { refreshMarket, availableWallets, explorer } from '../predict-client.js';
import { eventState as computeEventState, eventPollMs, createMarketSync, upsertMarket, walletBrowseLinks, formatEventRecord } from '../event-phase.js';
import { $, el, externalLink, setText, coarsePointer, focusInto } from './dom.js';
import { format, shortWallet, solscanAccount, timeLeft, upper, winningSideOf } from './format.js';
import { journal, FAILED_STATES } from './journal.js';
import { state, currentWallet, on } from './state.js';
import { selectMarket } from './markets.js';
import { chooseSide } from './trade.js';
import { claimMarketWinnings } from './position.js';
import { createAndFund } from './wallet-view.js';
import { loadVaults, selectVault } from './vaults.js';

const PHASE = {
  loading: ['live', 'Loading'], funding: ['funding', 'Backing open'], launching: ['closed', 'Launching soon'], opening: ['live', 'Opening trading…'],
  live: ['live', 'Live'], closed: ['closed', 'Closed · result pending'], resolved: ['resolved', 'Resolved'],
};
const CLOCK_LABEL = { funding: 'Backing closes in', launching: 'Launch', opening: 'Launch', live: 'Closes in', closed: 'Closed', resolved: 'Resolved', loading: 'Closes in' };
const STEPS = ['eventStepFund', 'eventStepCall', 'eventStepReceipt'];

let pollTimer = null;
const currentEventState = () => computeEventState({ event: state.activeEvent, vaults: state.vaults, markets: state.markets, selected: state.selected });
const eventLink = () => `${location.origin}${location.pathname}?event=${encodeURIComponent(state.activeEvent.slug)}`;
const countdown = toSec => timeLeft(toSec, { closed: 'now', underMinute: '<1m' });
const resultLabel = market => { const side = winningSideOf(market); return side ? upper(side) : null; };

function eventNote(text, tone = '') {
  const note = $('eventNote');
  note.textContent = text;
  note.dataset.tone = tone;
}

function replaceUrlParam(name, value) {
  const params = new URLSearchParams(location.search);
  if (params.get(name) === value) return;
  params.set(name, value);
  history.replaceState(null, '', `${location.pathname}?${params}${location.hash}`);
}

function showMissingEvent() {
  setText({ eventTitle: 'This event link isn’t active.', eventHost: 'It may have ended or the link may be mistyped.' });
  $('eventStatus').hidden = true;
  $('event').querySelector('.event-grid').hidden = true;
  $('eventTitle').after(el('a', { className: 'event-btn', href: `${location.pathname}#markets` }, 'See live markets'));
  document.body.classList.remove('event-mode');
}

function renderHost(event) {
  const host = $('eventHost');
  host.replaceChildren();
  if (!event.host) { host.textContent = 'Live prediction event on Solana devnet'; return; }
  host.append('Hosted by ', event.hostUrl ? externalLink(event.hostUrl, event.host) : event.host);
}

async function renderQr(link) {
  try {
    const svg = await QRCode.toString(link, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0b1013', light: '#ffffff' } });
    $('eventQr').src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  } catch { $('eventQr').hidden = true; }
}

/** Phone users who scanned the QR in their camera app can hop into their wallet's own browser. */
function renderWalletOpen() {
  const injected = availableWallets().some(w => w.installed);
  const links = coarsePointer() && !injected ? walletBrowseLinks(eventLink()) : [];
  $('eventWalletOpen').hidden = !links.length;
  $('eventWalletLinks').replaceChildren(...links.map(l => el('a', { href: l.href, rel: 'noopener noreferrer' }, l.label)));
}

async function showLiveEventChip() {
  try {
    const response = await fetch('/api/predict/events', { signal: AbortSignal.timeout(8000) });
    const next = response.ok ? (await response.json()).events?.find(e => Date.parse(e.closesAt) > Date.now()) : null;
    if (!next) return;
    $('liveEventText').textContent = `Live event: ${next.title}`;
    $('liveEventChip').href = `?event=${encodeURIComponent(next.slug)}`;
    $('liveEventChip').hidden = false;
  } catch { /* the chip is optional */ }
}

export async function bootEvent() {
  const slug = new URLSearchParams(location.search).get('event');
  if (!slug) return void showLiveEventChip();
  document.body.classList.add('event-mode');
  $('event').hidden = false;
  try {
    const response = await fetch(`/api/predict/event?slug=${encodeURIComponent(slug)}`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('not found');
    state.activeEvent = (await response.json()).event;
  } catch { return showMissingEvent(); }
  const event = state.activeEvent;
  // Point the existing loaders at the event's market and vault.
  if (event.marketPda) replaceUrlParam('market', event.marketPda);
  if (event.vaultPda) replaceUrlParam('vault', event.vaultPda);
  document.title = `${event.title} · Fuse`;
  renderHost(event);
  setText({ eventTitle: event.title, eventRule: event.rule, eventSource: event.resultSource.label, eventLinkText: eventLink().replace(/^https?:\/\//, '') });
  $('eventSource').href = event.resultSource.url;
  if (event.resolutionEvidenceUrl) $('eventEvidence').href = event.resolutionEvidenceUrl;
  renderWalletOpen();
  setTimeout(renderWalletOpen, 1500); // extensions can inject a moment after load
  await renderQr(eventLink());
  if (event.nextEventSlug) { $('eventNext').hidden = false; $('eventNext').href = `?event=${encodeURIComponent(event.nextEventSlug)}`; }
  bindEventControls();
  renderEvent();
}

// The vault launched while the page was open: read the new market from chain and switch to it.
const marketSync = createMarketSync({
  fetchMarket: refreshMarket,
  onMarket(market) {
    state.markets = upsertMarket(state.markets, market);
    replaceUrlParam('market', market.marketPda);
    // Never swap the selected market under an in-flight trade; the next render picks it up.
    if (!state.busy && state.selected?.marketPda !== market.marketPda) selectMarket(market);
    else renderEvent();
  },
});

/** Re-read the event's vault on a phase-dependent cadence (5 s around the launch). */
export function scheduleEventPoll() {
  clearTimeout(pollTimer);
  if (!state.activeEvent?.vaultPda) return;
  const { phase, vault } = currentEventState();
  if (['live', 'closed', 'resolved'].includes(phase)) return; // the 30 s refresh covers these
  pollTimer = setTimeout(async () => {
    if (!document.hidden) { await loadVaults({ quiet: true }); renderEvent(); }
    scheduleEventPoll();
  }, eventPollMs({ phase, vault }));
}

export function renderEventClock() {
  if (!state.activeEvent) return;
  const { vault, market, phase } = currentEventState();
  const closesAt = Date.parse(state.activeEvent.closesAt) / 1000;
  $('eventTimeLabel').textContent = CLOCK_LABEL[phase];
  $('eventTime').textContent = phase === 'funding' ? countdown(vault.commitEndTs)
    : phase === 'live' ? countdown(market.endTs)
    : phase === 'launching' ? 'Pending' : phase === 'opening' ? 'Now' : phase === 'loading' ? countdown(closesAt)
    : new Date((market?.endTs || closesAt) * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function latestEventReceipt(vault, marketPda) {
  const me = currentWallet();
  if (!me) return null;
  return journal().find(e => e.wallet === me && ((marketPda && e.marketPda === marketPda && !e.kind) || (vault && e.kind === 'VAULT_COMMIT' && e.marketPda === vault.vaultPda))) || null;
}

let recordAt = 0, recordFor = null;
/** The event market's own record: finalized, attested trades, volume, fees and the latest receipts. */
async function loadEventRecord(marketPda) {
  if (recordFor === marketPda && Date.now() - recordAt < 8000) return;
  recordFor = marketPda; recordAt = Date.now();
  try {
    const res = await fetch(`/api/predict/stats?market=${encodeURIComponent(marketPda)}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const rec = res.ok ? formatEventRecord(await res.json()) : null;
    if (!rec || currentEventState().marketPda !== marketPda) return;
    setText({ recTraders: rec.traders, recTrades: rec.trades, recSplit: rec.split, recVolume: rec.volume, recFees: rec.fees });
    $('recReceipts').replaceChildren(...rec.receipts.map(r => el('li', {}, externalLink(r.href, r.text))));
    $('eventRecord').hidden = false;
  } catch { /* the record is informational; the next poll retries */ }
}

function renderPrice(phase, market, vault) {
  const odds = vault ? vaultOdds(vault) : null;
  let label, value;
  if (phase === 'resolved') { label = 'Result'; value = resultLabel(market) ?? '—'; }
  else if (market && Number.isFinite(market.price)) { label = phase === 'closed' ? 'Final YES price' : 'Chance of YES right now'; value = `${format(market.price * 100, 1)}%`; }
  else if (odds) { label = 'Backers saying YES'; value = `${format(odds.yesPct, 0)}%`; }
  else { label = phase === 'loading' ? 'Loading the market from Solana devnet…' : 'Chance of YES'; value = ''; }
  setText({
    eventYesLabel: label, eventYes: value,
    eventOpening: Number.isFinite(market?.openingPriceBps) && market.openingPriceBps > 0 ? `${format(market.openingPriceBps / 100, 1)}% YES` : 'Set at launch',
  });
  const backing = $('eventBacking');
  if (!vault) { backing.textContent = '—'; return; }
  backing.replaceChildren(`${format(Number(vault.yesTotal) + Number(vault.noTotal), 0)} mUSDC`, odds ? el('small', {}, `${format(odds.yesPct, 0)}% said YES`) : '');
}

const CALL_COPY = {
  funding: ['Back the market', 'Commit test mUSDC to YES or NO. Commitments set the opening odds and become the market’s liquidity when it launches.'],
  launching: ['Trading opens at launch', 'Backing has closed. Trading starts as soon as the market launches.'],
  opening: ['Trading is opening', 'The market just launched. Loading it from Solana devnet; this page switches to live trading on its own.'],
  resolved: ['Claim your payout', 'Each winning token pays 1 mUSDC. If you backed the vault, claim your pool share from the vault section.'],
};

function renderCall(phase, receipt) {
  const [title, text] = phase === 'closed'
    ? ['Trading has closed', `The result comes from ${state.activeEvent.resultSource.label}. Winners can claim once it’s posted.`]
    : CALL_COPY[phase] ?? ['Make your call', 'Back YES or NO. Sell any time before the close if you change your mind.'];
  setText({ eventCallTitle: title, eventCallText: text });
  const [yes, no] = [$('eventYesBtn'), $('eventNoBtn')];
  $('eventSides').hidden = !['funding', 'live', 'resolved'].includes(phase);
  yes.textContent = phase === 'resolved' ? 'Claim winnings' : 'Back YES';
  no.hidden = phase === 'resolved';
  no.textContent = 'Back NO';
  for (const b of [yes, no]) b.disabled = state.busy || !['funding', 'live', 'resolved'].includes(phase);
  $('eventStepCall').dataset.done = String(Boolean(receipt));
}

function renderReceipt(receipt) {
  const box = $('eventReceiptText');
  if (!receipt) { box.textContent = 'Your call counts once it’s finalized on Solana. It then shows in the standings.'; return false; }
  const vaultCommit = receipt.kind === 'VAULT_COMMIT';
  const what = vaultCommit ? `Backed ${upper(receipt.side)} with ${format(receipt.amount)} mUSDC` : `${receipt.action === 'sell' ? 'Sold' : 'Bought'} ${upper(receipt.side)}`;
  const status = vaultCommit ? 'confirmed on Solana' : receipt.status === 'FINALIZED' ? 'finalized on Solana and counted'
    : FAILED_STATES.has(receipt.status) ? 'not counted: check the receipt' : 'waiting for finality…';
  box.replaceChildren(`${what}: ${status}. `, externalLink(explorer(receipt.signature), 'View on Solscan'));
  return vaultCommit || receipt.status === 'FINALIZED';
}

export function renderEvent() {
  if (!state.activeEvent) return;
  const { vault, market, marketPda, phase } = currentEventState();
  if (marketPda && !market) void marketSync.sync(marketPda);
  const showEvidence = phase === 'resolved' && Boolean(state.activeEvent.resolutionEvidenceUrl);
  $('eventEvidenceLabel').hidden = $('eventEvidenceRow').hidden = !showEvidence;
  if (market) { $('eventMarketLink').href = solscanAccount(market.marketPda); void loadEventRecord(market.marketPda); }
  else $('eventRecord').hidden = true;
  const [tone, label] = PHASE[phase];
  $('eventStatus').dataset.tone = tone;
  $('eventStatus').textContent = phase === 'resolved' ? `Resolved · ${resultLabel(market) ?? 'see result'}` : label;
  renderPrice(phase, market, vault);
  renderEventClock();

  const wallet = currentWallet();
  const funded = Boolean(wallet) && state.walletBalance != null && state.walletBalance > 0;
  $('eventStepFund').dataset.done = String(funded);
  $('eventFundBtn').hidden = funded;
  setText({
    eventFundBtn: wallet ? 'Top up test funds' : 'Get test funds',
    eventFundText: funded ? `You have ${format(state.walletBalance)} test mUSDC.` : 'Devnet mUSDC and SOL. No real money and no sign-up.',
  });
  const receipt = latestEventReceipt(vault, marketPda);
  renderCall(phase, receipt);
  const finalized = renderReceipt(receipt);
  $('eventStepReceipt').dataset.done = String(finalized);
  const current = !funded ? 'eventStepFund' : !receipt ? 'eventStepCall' : !finalized ? 'eventStepReceipt' : null;
  for (const id of STEPS) $(id).dataset.current = String(id === current);
}

function renderEventBoard({ rows, market }) {
  if (!state.activeEvent || !market || market.marketPda !== currentEventState().marketPda) return;
  $('eventBoardTitle').textContent = market.resolved ? 'Final standings' : 'Leading right now';
  const ranked = rows.filter(r => r.rank !== null).slice(0, 5);
  const me = currentWallet();
  $('eventBoard').replaceChildren(...(ranked.length ? ranked.map(r => el('li', { className: r.wallet === me ? 'me' : '' },
    el('span', {}, r.wallet === me ? 'You' : shortWallet(r.wallet)),
    el('span', { className: r.result > 0 ? 'pos' : r.result < 0 ? 'neg' : '' }, `${r.result > 0 ? '+' : r.result < 0 ? '−' : ''}${Math.abs(r.result).toFixed(2)}`)))
    : [el('li', { className: 'event-board-empty' }, 'No finalized calls yet. Be the first.')]));
}

async function eventCall(which) {
  const { vault, market, phase } = currentEventState();
  if (phase === 'resolved') {
    $('claimMarketPda').value = market.marketPda;
    eventNote('Claiming your winnings…');
    await claimMarketWinnings();
    const status = $('statusText');
    eventNote(status.textContent, /error/.test(status.className) ? 'error' : 'ok');
    return renderEvent();
  }
  if (phase === 'funding' && vault) {
    selectVault(vault, which);
    eventNote(`Backing ${upper(which)}: enter an amount and confirm in the vault section.`);
    return focusInto('vaultAmount');
  }
  if (phase === 'live' && market) {
    if (state.selected?.marketPda !== market.marketPda) selectMarket(market);
    chooseSide(which);
    eventNote(`Calling ${upper(which)}: choose an amount, review the minimum and confirm.`);
    focusInto('tradeAmount');
  }
}

function bindEventControls() {
  $('eventYesBtn').addEventListener('click', () => eventCall('yes'));
  $('eventNoBtn').addEventListener('click', () => eventCall('no'));
  $('eventFundBtn').addEventListener('click', () => createAndFund({ report: (text, tone) => eventNote(text, tone || ''), statusId: 'eventNote' }));
  $('eventShareBtn').addEventListener('click', async () => {
    const link = eventLink();
    try {
      if (navigator.share && coarsePointer()) { await navigator.share({ title: state.activeEvent.title, url: link }); return; }
      await navigator.clipboard.writeText(link);
      $('eventShareBtn').textContent = 'Link copied';
      setTimeout(() => { $('eventShareBtn').textContent = 'Copy link'; }, 2000);
    } catch { /* share sheet dismissed */ }
  });
}

on('standings', renderEventBoard);
