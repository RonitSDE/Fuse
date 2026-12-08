// Live YES-price chart: only real onchain reads become points, and the 15 s timer survives an empty page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// The real client needs Vite's import.meta.env and devnet; the chart only needs refreshMarket.
registerHooks({ load: (url, ctx, next) => url.endsWith('/apps/predict/src/predict-client.js')
  ? { format: 'module', shortCircuit: true, source: "export async function refreshMarket() { throw Error('RPC down'); } export const getWallet = () => null;" }
  : next(url, ctx) });

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
globalThis.document = { getElementById: () => null };

const { recordPrice, tickPriceChart } = await import('../apps/predict/src/ui/price-chart.js');
const { state } = await import('../apps/predict/src/ui/state.js');
const points = pda => JSON.parse(store.get(`fuse-price-history-v1:${pda}`) || '[]');

test('a cached price re-rendered later is not recorded as a new observation', () => {
  const m = { marketPda: 'M1', price: 0.6, observedAtMs: 1_000_000 };
  recordPrice(m);
  recordPrice(m); // e.g. renderHeroChart after a failed RPC read, same cached market
  recordPrice({ ...m, observedAtMs: undefined });
  assert.equal(points('M1').length, 1);
  assert.deepEqual(points('M1')[0], { t: 1000, p: 0.6 });
  recordPrice({ ...m, price: 0.62, observedAtMs: 1_030_000 });
  assert.equal(points('M1').length, 2, 'a genuinely new read is recorded');
});

test('the chart timer does not throw with no selected market and no top-card market', async () => {
  state.selected = null; state.heroMarket = null; state.busy = false;
  assert.equal(await tickPriceChart(), false);
});

test('a failed RPC read adds no point for the selected market', async () => {
  state.selected = { marketPda: 'M2', price: 0.4, observedAtMs: 2_000_000 };
  state.heroMarket = state.selected;
  recordPrice(state.selected);
  assert.equal(await tickPriceChart(), false);
  await tickPriceChart();
  assert.equal(points('M2').length, 1);
});
