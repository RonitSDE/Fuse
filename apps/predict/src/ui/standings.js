// "Who called it best": ranked finalized Fuse trades for the selected market.
import { rankPositions } from '../../../../src/predict/leaderboard.mjs';
import { $, el, externalLink } from './dom.js';
import { format, pct, signed, toneOf, shortWallet, solscanAccount, winningSideOf, upper, fromRaw } from './format.js';
import { isOpen } from './market-rules.js';
import { state, currentWallet, emit } from './state.js';

const TOP_ROWS = 50;
let revision = 0;

export async function loadStandings() {
  const market = state.selected, current = ++revision;
  if (!market) {
    $('standingsSub').textContent = 'Pick a market to see its standings.';
    return renderMessage('Choose a market to load its finalized Fuse trades.');
  }
  try {
    const response = await fetch(`/api/predict/standings?market=${encodeURIComponent(market.marketPda)}`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (current !== revision || state.selected?.marketPda !== market.marketPda) return;
    render(market, data.positions || []);
  } catch {
    if (current === revision) renderMessage('Standings are unavailable right now. They refresh every 30 seconds.');
  }
}

function renderMessage(text, link) {
  emit('standings', { rows: [], market: state.selected });
  const cell = el('td', { colSpan: 6, className: 'standings-empty' }, text, link && ' ', link && el('a', { href: link.href }, link.text));
  $('standingsBody').replaceChildren(el('tr', {}, cell));
  $('standingsYou').hidden = true;
}

function subtitle(market, winner) {
  if (market.resolved) return `“${market.name}” resolved${winner ? ` ${upper(winner)}` : ''}. Final standings value each winning token at 1 mUSDC.`;
  if (isOpen(market)) return `“${market.name}” is live. Standings value tokens at the current YES price of ${pct(market.price)} and move with it.`;
  return `“${market.name}” has closed. Standings use the last YES price until the result is in.`;
}

function holding(row) {
  const yes = fromRaw(Number(row.yesRaw)), no = fromRaw(Number(row.noRaw));
  return [yes > 0 && `${format(yes)} YES`, no > 0 && `${format(no)} NO`].filter(Boolean).join(' · ') || 'Exited';
}

function standingsRow(row, me) {
  const result = el('td', { className: `num ${toneOf(row.result)}`.trim() }, row.partial ? 'Unranked' : signed(row.result));
  if (row.partial) result.title = 'Trade history is incomplete or a sale has no matching Fuse purchase.';
  return el('tr', { className: row.wallet === me ? 'me' : '' },
    el('td', { className: 'rank' }, String(row.rank ?? '–')),
    el('td', {}, externalLink(solscanAccount(row.wallet), shortWallet(row.wallet))),
    el('td', {}, holding(row)),
    el('td', { className: 'num' }, format(row.spent)),
    result,
    el('td', { className: `num ${toneOf(row.returnPct)}`.trim() }, row.returnPct === null ? '—' : `${signed(row.returnPct)}%`));
}

function renderYou(market, rows, mine) {
  $('standingsYou').hidden = !mine;
  if (!mine) return;
  const ranked = rows.filter(row => row.rank !== null).length;
  const note = mine.partial
    ? 'A sale had no matching Fuse purchase, or your trade history is incomplete, so this wallet isn’t ranked.'
    : mine.result === null ? '' : `${signed(mine.result)} mUSDC result`;
  $('standingsYou').replaceChildren(
    el('small', {}, market.resolved ? 'Your final rank' : 'Your rank right now'),
    el('strong', {}, mine.rank ? `#${mine.rank} of ${ranked}` : 'Unranked'),
    el('span', {}, note));
}

function render(market, positions) {
  const winner = market.resolved ? winningSideOf(market) : null;
  const rows = rankPositions(positions, winner ? { winningSide: winner } : { priceYes: market.price });
  emit('standings', { rows, market });
  $('standingsSub').textContent = subtitle(market, winner);
  $('standingsCaption').textContent = `Standings for ${market.name}`;
  if (!rows.length) {
    const open = isOpen(market);
    return renderMessage(open ? 'No finalized trades on this market yet. Make the first call:' : 'No finalized Fuse trades were made on this market.',
      open ? { href: '#markets', text: 'Trade YES or NO' } : null);
  }
  const me = currentWallet();
  $('standingsBody').replaceChildren(...rows.slice(0, TOP_ROWS).map(row => standingsRow(row, me)));
  renderYou(market, rows, rows.find(r => r.wallet === me));
}
