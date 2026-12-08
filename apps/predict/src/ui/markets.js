// Market discovery (search, categories, sort), the market list, the hero card and the live-market panel.
import { fetchMarketList, refreshMarket, connection } from '../predict-client.js';
import { $, el, setText, setWidth } from './dom.js';
import { format, pct, timeLeft, shortDateTime, solscanAccount } from './format.js';
import { CATEGORIES, categoryOf, categoryLabel, categoryCounts, filterMarkets, isOpen, marketStatus, nextToClose } from './market-rules.js';
import { state, emit } from './state.js';
import { setStatus } from './status.js';
import { renderHeroChart } from './price-chart.js';

const SOON_SECONDS = 3600;

export function selectMarket(market) {
  state.selected = market;
  emit('market', market);
}

function renderChips() {
  const counts = categoryCounts(state.markets);
  $('marketChips').replaceChildren(...CATEGORIES
    .filter(([id]) => id === 'all' || counts[id])
    .map(([id, label]) => el('button', { type: 'button', className: 'chip', dataset: { cat: id }, 'aria-pressed': String(state.filters.category === id) },
      label, el('span', {}, String(counts[id] || 0)))));
}

function marketRow(m) {
  const now = Date.now() / 1000;
  const yes = Number.isFinite(m.price) ? Math.round(m.price * 100) : null;
  const chosen = state.selected?.marketPda === m.marketPda;
  const soon = m.endTs - now < SOON_SECONDS;
  const endsClass = !isOpen(m) ? 'closed' : soon ? 'soon' : '';
  const endsText = !isOpen(m) ? marketStatus(m) : `${soon ? 'Closing · ' : ''}${timeLeft(m.endTs)}`;
  const bar = el('i');
  bar.style.width = `${yes ?? 50}%`;
  return el('button', { type: 'button', className: `market-row${chosen ? ' selected' : ''}`, 'aria-pressed': String(chosen), dataset: { market: m.marketPda } },
    el('span', { className: 'row-main' },
      el('span', { className: 'row-tags' },
        el('span', { className: 'row-cat' }, categoryLabel(categoryOf(m.name))),
        el('span', { className: `row-ends ${endsClass}`.trim() }, endsText)),
      el('b', {}, m.name),
      el('span', { className: 'row-meta' }, `#${Number(m.marketId) || '?'} · Ends ${shortDateTime(m.endTs)}`),
      el('span', { className: 'row-bar' }, bar)),
    el('span', { className: 'row-odds' },
      el('span', { className: 'odd yes' }, 'Yes ', el('b', {}, `${yes ?? '—'}¢`)),
      el('span', { className: 'odd no' }, 'No ', el('b', {}, yes == null ? '—' : `${100 - yes}¢`))));
}

const emptyList = text => el('div', { className: 'market-loading' }, text);

export function renderMarkets() {
  const open = state.markets.filter(m => isOpen(m)).length;
  const closed = state.markets.length - open;
  $('marketCount').textContent = `${open} live market${open === 1 ? '' : 's'}${closed ? ` · ${closed} closed` : ''} · onchain`;
  renderChips();
  renderHero();
  const list = $('marketsList');
  if (!state.markets.length) return list.replaceChildren(emptyList('No active PREDICT markets were found on devnet right now. Markets appear here as soon as a builder creates one.'));
  const view = filterMarkets(state.markets, state.filters);
  list.replaceChildren(...(view.length ? view.map(marketRow) : [emptyList('No live markets match this filter.')]));
}

function renderHero() {
  state.heroMarket = nextToClose(state.markets);
  $('chipMarkets').textContent = format(state.markets.filter(m => isOpen(m)).length, 0);
  const m = state.heroMarket;
  $('heroTrade').disabled = !m;
  if (!m) { renderHeroChart(); return setText({ heroLiveTitle: 'No live market on devnet right now', heroLiveEnds: '—' }); }
  setText({
    heroLiveTitle: m.name, heroLiveEnds: `Closes in ${timeLeft(m.endTs)}`,
    heroYes: pct(m.price), heroNo: pct(1 - m.price), heroLiveMeta: `Market #${m.marketId} · PREDICT pm-AMM`,
  });
  setWidth('heroBar', m.price * 100);
  renderHeroChart();
}

export function renderLive() {
  const m = state.selected;
  if (!m) { $('liveMarketName').textContent = 'Choose a market above'; return; }
  const now = Date.now() / 1000;
  const yes = Number.isFinite(m.price) ? m.price : null;
  $('liveMarketLink').href = solscanAccount(m.marketPda);
  $('liveSplitYes').style.flexGrow = String(Math.max(2, yes == null ? 50 : yes * 100));
  $('liveSplitNo').style.flexGrow = String(Math.max(2, yes == null ? 50 : 100 - yes * 100));
  const elapsed = Number.isFinite(m.startTs) && m.endTs > m.startTs
    ? Math.min(1, Math.max(0, (now - m.startTs) / (m.endTs - m.startTs))) : null;
  setText({
    liveMarketName: m.name,
    liveYes: yes == null ? '—' : pct(yes), liveNo: yes == null ? '—' : pct(1 - yes),
    liveStart: Number.isFinite(m.startTs) ? shortDateTime(m.startTs) : '—',
    liveEnd: shortDateTime(m.endTs), liveLeft: timeLeft(m.endTs),
    liveOpen: Number.isFinite(m.openingPriceBps) ? `${(m.openingPriceBps / 100).toFixed(1)}%` : '—',
    liveElapsed: elapsed == null ? '—' : pct(elapsed),
    liveStatus: m.resolved ? 'Resolved' : m.endTs <= now ? 'Closed' : 'Open',
  });
  setWidth('liveTimeBar', (elapsed ?? 0) * 100);
}

export function renderDecay() {
  const from = state.selected?.startTs, end = state.selected?.endTs;
  if (!Number.isFinite(from) || !Number.isFinite(end) || end <= from) {
    return setText({ decayFactor: '—', decayNote: 'Onchain market timing unavailable' });
  }
  const proportion = Math.min(1, Math.max(0, (end - Date.now() / 1000) / (end - from)));
  setText({
    decayFactor: pct(Math.sqrt(proportion)),
    decayNote: "From this market's onchain start and end time. pm-AMM liquidity shrinks with √(time left) as expiry approaches.",
  });
}

export async function refreshSlot() {
  try { $('chipSlot').textContent = format(await connection.getSlot('confirmed'), 0); } catch { /* the chip keeps its last value */ }
}

// quiet: a background refresh. It keeps the current list on screen and on failure.
export async function loadMarkets({ quiet = false } = {}) {
  if (state.busy) return;
  if (!quiet) {
    setStatus('Reading PREDICT pm-AMM markets from Solana devnet…');
    $('marketCount').textContent = 'Fetching onchain';
  }
  try {
    let markets = await fetchMarketList();
    const deepLink = new URLSearchParams(location.search).get('market');
    const fallbackPda = quiet ? state.selected?.marketPda || deepLink : deepLink;
    if (fallbackPda && !markets.some(m => m.marketPda === fallbackPda)) {
      try {
        const market = await refreshMarket(fallbackPda);
        if (quiet || market.resolved) markets = [market, ...markets];
      } catch { /* discovery or the current selection can still be used */ }
    }

    const selectedPda = state.selected?.marketPda;
    const same = quiet && markets.find(m => m.marketPda === selectedPda);
    // Individual RPC failures can leave discovery incomplete, even when it returns successfully.
    if (quiet && (state.busy || !markets.length || (selectedPda && !same))) return;

    state.markets = markets;
    state.lastRefreshAt = Date.now();
    if (same) { state.selected = same; renderMarkets(); renderLive(); return; } // fresh numbers, no form reset
    selectMarket(markets.find(m => m.marketPda === (selectedPda || deepLink)) || markets[0] || null);
  } catch (error) {
    if (quiet) return; // keep the last good list; the next tick tries again
    state.markets = [];
    state.selected = null;
    $('marketsList').replaceChildren(el('p', { className: 'empty' }, `Onchain market discovery unavailable: ${error.message}. No markets are fabricated.`));
    $('marketCount').textContent = 'RPC unavailable';
    setStatus(`Market discovery failed: ${error.message}`, 'error');
  }
}

export function bindMarketControls() {
  $('marketSearch').addEventListener('input', e => { state.filters.query = e.target.value; renderMarkets(); });
  $('marketSort').addEventListener('change', e => { state.filters.sort = e.target.value; renderMarkets(); });
  $('marketChips').addEventListener('click', e => {
    const chip = e.target.closest('[data-cat]');
    if (!chip) return;
    state.filters.category = chip.dataset.cat;
    renderMarkets();
  });
  $('marketsList').addEventListener('click', e => {
    const row = e.target.closest('[data-market]');
    if (!row || state.busy) return;
    selectMarket(state.markets.find(m => m.marketPda === row.dataset.market));
    $('marketsList').querySelector('[aria-pressed="true"]')?.focus();
  });
  $('heroTrade').addEventListener('click', () => {
    if (!state.heroMarket || state.busy) return;
    selectMarket(state.markets.find(m => m.marketPda === state.heroMarket.marketPda) || state.heroMarket);
    $('markets').scrollIntoView({ behavior: 'smooth' });
  });
  $('refreshMarkets').addEventListener('click', loadMarkets);
}
