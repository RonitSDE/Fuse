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

/** Record a price read from the chain. Seconds for t, 0–1 for p. */
export function recordPrice(market, price = market?.price, t = Date.now() / 1000) {
  if (!market?.marketPda || !Number.isFinite(price)) return;
  const points = load(market.marketPda);
  const last = points.at(-1);
  if (last && t - last.t < 5) last.p = price; // two reads in the same moment: keep the newer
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

export function renderPriceChart() {
  const box = $('priceChart');
  if (!box) return;
  const m = state.selected;
  if (!m) { box.hidden = true; return; }
  box.hidden = false;

  const pts = series(m);
  const now = pts.at(-1)?.p ?? m.price;
  const first = pts[0];
  $('chartNow').textContent = Number.isFinite(now) ? `${pct(now)} YES` : '—';
  const change = Number.isFinite(now) && first && pts.length > 1 ? (now - first.p) * 100 : null;
  const delta = $('chartDelta');
  delta.textContent = change == null ? 'Collecting live prices…' : `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(1)} pts since ${first.open ? 'open' : clock(first.t, 0)}`;
  delta.className = `chart-delta ${change == null ? '' : change >= 0 ? 'up' : 'down'}`;
  $('chartLive').hidden = m.resolved || m.endTs <= Date.now() / 1000;

  const plot = $('chartSvg');
  plot.replaceChildren();
  const x0 = pts[0]?.t ?? Date.now() / 1000, x1 = Math.max(pts.at(-1)?.t ?? x0, x0 + 60);
  const X = t => PAD.l + ((t - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const Y = p => PAD.t + (1 - p) * (H - PAD.t - PAD.b);

  for (const g of [0.25, 0.5, 0.75]) {
    plot.append(svg('line', { x1: PAD.l, x2: W - PAD.r, y1: Y(g), y2: Y(g), class: 'chart-grid' }));
    const label = svg('text', { x: W - PAD.r + 8, y: Y(g) + 4, class: 'chart-axis' }); label.textContent = `${g * 100}%`; plot.append(label);
  }
  if (pts.length) {
    for (const [t, anchor] of [[x0, 'start'], [x1, 'end']]) {
      const label = svg('text', { x: anchor === 'start' ? PAD.l : W - PAD.r, y: H - 5, 'text-anchor': anchor, class: 'chart-axis' });
      label.textContent = clock(t, x1 - x0); plot.append(label);
    }
  }
  if (pts.length === 0) return;
  // Step line: the price holds until the next read, so nothing is drawn that wasn't observed.
  let d = `M${X(pts[0].t).toFixed(1)},${Y(pts[0].p).toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) d += `H${X(pts[i].t).toFixed(1)}V${Y(pts[i].p).toFixed(1)}`;
  const area = `${d}V${Y(0)}H${X(pts[0].t).toFixed(1)}Z`;
  plot.append(svg('path', { d: area, class: 'chart-area' }), svg('path', { d, class: 'chart-line' }));
  const last = pts.at(-1);
  plot.append(svg('circle', { cx: X(last.t), cy: Y(last.p), r: 9, class: 'chart-pulse' }), svg('circle', { cx: X(last.t), cy: Y(last.p), r: 4, class: 'chart-dot' }));
  $('chartNote').textContent = `${pts.length} onchain price read${pts.length === 1 ? '' : 's'} from Solana devnet${first.open ? ', starting at the opening price' : ''}. Updates every 15 s while this page is open.`;
}

/** Fresh read of the selected market from the chain; returns the updated market or null. */
export async function tickPriceChart() {
  const m = state.selected;
  if (!m || m.resolved || state.busy) return null;
  try {
    const fresh = await refreshMarket(m.marketPda);
    if (state.selected?.marketPda !== m.marketPda) return null; // the user moved on
    Object.assign(m, { price: fresh.price, raw: fresh.raw ?? m.raw });
    recordPrice(m);
    renderPriceChart();
    return m;
  } catch { return null; } // one failed read: the next tick tries again
}

