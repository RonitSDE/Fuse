// Live YES-price chart for the selected market. Every point is a price read from Solana devnet:
// the market's onchain opening price, then a fresh read every 15 s while the page is open. Points
// are kept in this browser, so the line keeps growing across visits. Nothing is interpolated or
// invented between reads.
import { refreshMarket } from '../predict-client.js';
import { $ } from './dom.js';
import { pct } from './format.js';
import { state } from './state.js';

const KEY = pda => `fuse-price-history-v1:${pda}`;
const MAX_POINTS = 600;
const W = 600, H = 168, PAD = { l: 6, r: 44, t: 10, b: 22 };
const SVG = 'http://www.w3.org/2000/svg';

function load(pda) {
  try { return JSON.parse(localStorage.getItem(KEY(pda)) || '[]').filter(p => Number.isFinite(p.t) && Number.isFinite(p.p)); }
  catch { return []; }
}
function save(pda, points) {
  try { localStorage.setItem(KEY(pda), JSON.stringify(points.slice(-MAX_POINTS))); } catch { /* storage full or blocked: the chart still draws */ }
}

/** Record a price read from the chain. Only a real read counts: its time is the read's own
 *  observedAtMs, so re-rendering a cached market (or a failed RPC refresh) adds nothing. */
export function recordPrice(market) {
  const price = market?.price, t = market?.observedAtMs / 1000;
  if (!market?.marketPda || !Number.isFinite(price) || !Number.isFinite(t)) return;
  const points = load(market.marketPda);
  const last = points.at(-1);
  if (last && t <= last.t) return; // this read (or a newer one) is already on the line
  if (last && t - last.t < 5) Object.assign(last, { t, p: price }); // two reads in the same moment: keep the newer
  else points.push({ t, p: price });
  save(market.marketPda, points);
}

function series(m) {
  const points = load(m.marketPda);
  const open = Number.isFinite(m.openingPriceBps) && Number.isFinite(m.startTs) ? { t: m.startTs, p: m.openingPriceBps / 10_000, open: true } : null;
  const all = open && !points.some(p => p.t <= open.t) ? [open, ...points] : points;
  return all.sort((a, b) => a.t - b.t);
}

const svg = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

function clock(t, spanSecs) {
  const d = new Date(t * 1000);
  return spanSecs > 2 * 86400
    ? d.toLocaleDateString([], { month: 'short', day: 'numeric' })
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Draws a step line of observed prices into an <svg>. compact: no axes, for the top card.
function draw(plot, pts, { compact = false } = {}) {
  plot.replaceChildren();
  const pad = compact ? { l: 2, r: 8, t: 6, b: 6 } : PAD, h = compact ? 64 : H;
  plot.setAttribute('viewBox', `0 0 ${W} ${h}`);
  const x0 = pts[0]?.t ?? Date.now() / 1000, x1 = Math.max(pts.at(-1)?.t ?? x0, x0 + 60);
  const X = t => pad.l + ((t - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const Y = p => pad.t + (1 - p) * (h - pad.t - pad.b);
  for (const g of compact ? [0.5] : [0.25, 0.5, 0.75]) {
    plot.append(svg('line', { x1: pad.l, x2: W - pad.r, y1: Y(g), y2: Y(g), class: 'chart-grid' }));
    if (compact) continue;
    const label = svg('text', { x: W - pad.r + 8, y: Y(g) + 4, class: 'chart-axis' }); label.textContent = `${g * 100}%`; plot.append(label);
  }
  if (!compact && pts.length) {
    for (const [t, anchor] of [[x0, 'start'], [x1, 'end']]) {
      const label = svg('text', { x: anchor === 'start' ? pad.l : W - pad.r, y: h - 5, 'text-anchor': anchor, class: 'chart-axis' });
      label.textContent = clock(t, x1 - x0); plot.append(label);
    }
  }
  if (pts.length === 0) return;
  // Step line: the price holds until the next read, so nothing is drawn that wasn't observed.
  let d = `M${X(pts[0].t).toFixed(1)},${Y(pts[0].p).toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) d += `H${X(pts[i].t).toFixed(1)}V${Y(pts[i].p).toFixed(1)}`;
  plot.append(svg('path', { d: `${d}V${Y(0)}H${X(pts[0].t).toFixed(1)}Z`, class: 'chart-area' }), svg('path', { d, class: 'chart-line' }));
  const last = pts.at(-1);
  plot.append(svg('circle', { cx: X(last.t), cy: Y(last.p), r: compact ? 7 : 9, class: 'chart-pulse' }), svg('circle', { cx: X(last.t), cy: Y(last.p), r: compact ? 3 : 4, class: 'chart-dot' }));
}

function changeText(pts) {
  const first = pts[0], now = pts.at(-1)?.p;
  if (!first || pts.length < 2 || !Number.isFinite(now)) return { text: 'Collecting live prices…', tone: '' };
  const change = (now - first.p) * 100;
  return { text: `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(1)} pts since ${first.open ? 'open' : clock(first.t, 0)}`, tone: change >= 0 ? 'up' : 'down' };
}

export function renderPriceChart() {
  const box = $('priceChart');
  if (!box) return;
  const m = state.selected;
  if (!m) { box.hidden = true; return; }
  box.hidden = false;
  const pts = series(m);
  const now = pts.at(-1)?.p ?? m.price;
  $('chartNow').textContent = Number.isFinite(now) ? `${pct(now)} YES` : '—';
  const { text, tone } = changeText(pts);
  $('chartDelta').textContent = text;
  $('chartDelta').className = `chart-delta ${tone}`;
  $('chartLive').hidden = m.resolved || m.endTs <= Date.now() / 1000;
  draw($('chartSvg'), pts);
  if (pts.length) $('chartNote').textContent = `${pts.length} onchain price read${pts.length === 1 ? '' : 's'} from Solana devnet${pts[0].open ? ', starting at the opening price' : ''}. Updates every 15 s while this page is open.`;
}

/** The compact chart in the top "Next to close" card. */
export function renderHeroChart() {
  const box = $('heroChart'), m = state.heroMarket;
  if (!box) return;
  if (!m) { box.hidden = true; return; }
  box.hidden = false;
  recordPrice(m);
  const pts = series(m);
  const { text, tone } = changeText(pts);
  $('heroChartDelta').textContent = text;
  $('heroChartDelta').className = `chart-delta ${tone}`;
  draw($('heroChartSvg'), pts, { compact: true });
}

async function fresh(m) {
  const f = await refreshMarket(m.marketPda);
  Object.assign(m, { price: f.price, raw: f.raw ?? m.raw, observedAtMs: f.observedAtMs });
  recordPrice(m);
  return m;
}

/** Fresh onchain reads of the selected market and the top card's market. True if the selection changed price. */
export async function tickPriceChart() {
  if (state.busy) return false;
  const sel = state.selected, hero = state.heroMarket;
  const [a, b] = await Promise.allSettled([
    sel && !sel.resolved ? fresh(sel) : null,
    hero && !hero.resolved && hero.marketPda !== sel?.marketPda ? fresh(hero) : null,
  ]);
  if (hero && sel && hero.marketPda === sel.marketPda && a.status === 'fulfilled' && a.value) Object.assign(hero, { price: sel.price, observedAtMs: sel.observedAtMs });
  renderPriceChart();
  renderHeroChart();
  return a.status === 'fulfilled' && !!a.value && state.selected?.marketPda === sel?.marketPda;
}
