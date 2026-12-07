import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createPredictRegistry } from '../src/predict/registry.mjs';
import { handlePredictApi } from '../src/predict/api.mjs';
import { walletBrowseLinks, formatEventRecord } from '../apps/predict/src/event-phase.js';

const M = 'Market111111111111111111111111111111111111', OTHER = 'Other1111111111111111111111111111111111111';
const SIG = '5'.repeat(88);
const fin = { ok: true, evidence: 'FINALIZED_ONCHAIN_SWAP', attribution: 'FUSE_API_ATTESTED' };

test('v2.5.0 stats can be scoped to one event market', async () => {
  const storePath = path.join(await mkdtemp(path.join(os.tmpdir(), 'fuse-stats-')), 'r.json');
  await writeFile(storePath, JSON.stringify([
    { ...fin, signature: SIG, wallet: 'alice', marketPda: M, side: 'yes', action: 'buy', spent: 10, feeEstimate: 0.2 },
    { ...fin, signature: '6'.repeat(88), wallet: 'bob', marketPda: M, side: 'no', action: 'sell', received: 4, feeEstimate: 0.08 },
    { ...fin, signature: '7'.repeat(88), wallet: 'carol', marketPda: OTHER, side: 'yes', action: 'buy', spent: 50, feeEstimate: 1 },
    { ...fin, signature: '8'.repeat(88), wallet: 'dave', marketPda: M, side: 'yes', action: 'buy', spent: 9, attribution: 'NONE' }
  ]));
  const registry = createPredictRegistry({ storePath, lookup: async () => null, resolveMarketMints: async () => [], attestation: {} });
  const all = await registry.stats();
  const one = await registry.stats({ market: M });
  assert.equal(all.finalizedSwaps, 3);
  assert.equal(one.finalizedSwaps, 2, 'unattested and other-market trades are excluded');
  assert.equal(one.uniqueTradingWallets, 2);
  assert.equal(one.mUsdcVolume, 14);
  assert.equal(one.buys, 1); assert.equal(one.sells, 1);
  assert.ok(one.receipts.every(r => r.marketPda === M));
});

function fakeRes() {
  return { status: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v; }, writeHead(s, h) { this.status = s; Object.assign(this.headers, h); }, end(b) { this.body = b; } };
}
test('v2.5.0 market-scoped stats route rejects a malformed market', async () => {
  const res = fakeRes();
  await handlePredictApi({ method: 'GET', headers: {}, socket: { remoteAddress: '1.1.1.1' } }, res, new URL('http://x/api/predict/stats?market=nope'));
  assert.equal(res.status, 400);
  assert.match(JSON.parse(res.body).error, /market/);
});

test('v2.5.0 event record shows counts, volume, fees and linked receipts', () => {
  const rec = formatEventRecord({ finalizedSwaps: 3, uniqueTradingWallets: 2, buys: 2, sells: 1, mUsdcVolume: 21.5, feeEstimationMUsdc: 0.43,
    receipts: [{ signature: SIG, wallet: 'Wallet11111111111111111111111111111111111', action: 'sell', side: 'no', received: 4, spent: 0 },
               { signature: 'not a signature', wallet: 'x', action: 'buy', side: 'yes', spent: 1 }] });
  assert.equal(rec.trades, '3'); assert.equal(rec.traders, '2'); assert.equal(rec.split, '2 buys · 1 sell');
  assert.equal(rec.volume, '21.50'); assert.equal(rec.fees, '0.43');
  assert.equal(rec.receipts.length, 1, 'malformed signatures are not linked');
  assert.equal(rec.receipts[0].text, 'Sold NO · 4.00 mUSDC · Wall…1111');
  assert.equal(rec.receipts[0].href, `https://solscan.io/tx/${SIG}?cluster=devnet`);
  assert.equal(formatEventRecord(null), null);
  assert.equal(formatEventRecord({ error: 'x' }), null);
});

test('v2.5.0 open-in-wallet links use the documented browse universal links', () => {
  const page = 'https://fuse.example/?event=final';
  const [phantom, solflare] = walletBrowseLinks(page);
  const enc = encodeURIComponent(page), ref = encodeURIComponent('https://fuse.example');
  assert.equal(phantom.href, `https://phantom.app/ul/browse/${enc}?ref=${ref}`);
  assert.equal(solflare.href, `https://solflare.com/ul/v1/browse/${enc}?ref=${ref}`);
  assert.deepEqual(walletBrowseLinks('http://localhost:5173/?event=final'), [], 'wallets only open https pages');
  assert.deepEqual(walletBrowseLinks('javascript:alert(1)'), []);
  assert.deepEqual(walletBrowseLinks('not a url'), []);
});

const run = promisify(execFile);
test('v2.5.0 events checker passes a filled-in example and names a leftover placeholder', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fuse-events-'));
  const example = await readFile(new URL('../docs/events.example.json', import.meta.url), 'utf8');
  const filled = path.join(dir, 'events.json');
  await writeFile(filled, example.replace('REPLACE_WITH_VAULT_PDA', '9U45ziACBAj7634BZnkBxo2LvXjX37Qva7aiALLaZ3Jf'));
  const ok = await run(process.execPath, ['scripts/predict-events-check.mjs', filled]);
  assert.match(ok.stdout, /OK .*1 event/);
  await assert.rejects(run(process.execPath, ['scripts/predict-events-check.mjs', 'docs/events.example.json']),
    e => /vaultPda still holds the example placeholder/.test(e.stderr));
});

test('v2.5.0 render.yaml puts the event catalog on the persistent disk', async () => {
  const yaml = await readFile(new URL('../render.yaml', import.meta.url), 'utf8');
  assert.match(yaml, /key: PREDICT_EVENTS_FILE\s+#[^\n]*\n\s+value: \/var\/data\/events\.json/);
  assert.equal((yaml.match(/key: PREDICT_EVENTS_FILE/g) || []).length, 1);
});

// ---- v2.5.1: deployed-commit precedence and submission safeguards -------------------------------
import { deployedBuildSha } from '../src/predict/build-sha.mjs';
import { marketTraction, checkRepository } from '../src/predict/lifecycle-proof.mjs';

test('v2.5.1 Render commit wins over a hand-set BUILD_SHA', () => {
  const render = 'a'.repeat(40), manual = 'b'.repeat(40);
  assert.equal(deployedBuildSha({ RENDER_GIT_COMMIT: render, BUILD_SHA: manual }), render);
  assert.equal(deployedBuildSha({ BUILD_SHA: manual }), manual, 'BUILD_SHA is the fallback off Render');
  assert.equal(deployedBuildSha({ RENDER_GIT_COMMIT: 'not-a-sha', BUILD_SHA: manual }), manual);
  assert.equal(deployedBuildSha({}), null);
});

test('v2.5.1 runtime and registry report the Render commit', async () => {
  const src = await readFile(new URL('../src/predict/registry.mjs', import.meta.url), 'utf8');
  const rt = await readFile(new URL('../src/http/runtime.mjs', import.meta.url), 'utf8');
  assert.match(src, /buildSha: deployedBuildSha\(\)/);
  assert.match(rt, /buildSha: deployedBuildSha\(this\.env\)/);
});

test('v2.5.1 proof traction must be scoped to the featured market and keeps fee kinds apart', () => {
  const stats = { marketPda: M, finalizedSwaps: 5, buys: 3, sells: 2, uniqueTradingWallets: 3, repeatTraders: 1, mUsdcVolume: 69.28,
    feeEstimationMUsdc: 1.39, feeEvidence: 'ESTIMATE_NOT_EXACT_CHAIN_FEE_TRANSFER', observedDaoFeesMUsdc: 0.69, daoFeeTransactions: 5 };
  const t = marketTraction(stats, M);
  assert.equal(t.finalizedSwaps, 5); assert.equal(t.tradingAddresses, 3); assert.equal(t.mUsdcVolume, 69.28);
  assert.deepEqual(t.swapFees, { estimatedMUsdc: 1.39, estimateBasis: 'ESTIMATE_NOT_EXACT_CHAIN_FEE_TRANSFER', observedDaoMUsdc: 0.69, observedDaoFeeTransactions: 5 });
  assert.equal(marketTraction({ ...stats, observedDaoFeesMUsdc: null, daoFeeTransactions: 0 }, M).swapFees.observedDaoMUsdc, null, 'no observed fees is reported as none, not as the estimate');
  assert.throws(() => marketTraction({ ...stats, marketPda: undefined }, M), /not scoped to the featured market/, 'arena-wide stats are refused');
  assert.throws(() => marketTraction({ ...stats, marketPda: OTHER }, M), /not scoped/);
  assert.throws(() => marketTraction({ ...stats, buys: undefined }, M), /incomplete/);
});

const reply = status => ({ ok: status >= 200 && status < 300, status, body: { cancel: async () => {} } });
test('v2.5.1 repository check needs a public repo and, on GitHub, the deployed commit in it', async () => {
  const sha = 'c'.repeat(40), seen = [];
  const ok = await checkRepository({ url: 'https://github.com/org/fuse.git', sha, fetchImpl: async u => { seen.push(String(u)); return reply(200); } });
  assert.equal(ok.repositoryUrl, 'https://github.com/org/fuse');
  assert.equal(ok.commitUrl, `https://github.com/org/fuse/commit/${sha}`);
  assert.deepEqual(seen, ['https://github.com/org/fuse.git', `https://github.com/org/fuse/commit/${sha}`]);
  await assert.rejects(checkRepository({ url: 'https://github.com/org/private', sha, fetchImpl: async () => reply(404) }), /not publicly reachable/);
  await assert.rejects(checkRepository({ url: 'https://github.com/org/fuse', sha, fetchImpl: async u => reply(String(u).includes('/commit/') ? 404 : 200) }), /not public in org\/fuse/);
  await assert.rejects(checkRepository({ url: 'http://github.com/org/fuse', sha, fetchImpl: async () => reply(200) }), /HTTPS/);
  await assert.rejects(checkRepository({ url: 'https://github.com/org', sha, fetchImpl: async () => reply(200) }), /GitHub repository/);
  const other = await checkRepository({ url: 'https://gitlab.com/org/fuse/', sha, fetchImpl: async () => reply(200) });
  assert.deepEqual(other, { repositoryUrl: 'https://gitlab.com/org/fuse', commitUrl: null });
});

test('v2.5.1 submission checker asks for the featured market stats and the repo', async () => {
  const src = await readFile(new URL('../scripts/predict-submission-check.mjs', import.meta.url), 'utf8');
  assert.match(src, /statsUrl\.searchParams\.set\('market', input\.marketPda\)/);
  assert.match(src, /marketTraction\(stats, input\.marketPda\)/);
  assert.match(src, /PREDICT_REPO_URL/);
});

// ---- v2.5.2: resolution evidence must be the outside source --------------------------------------
import { checkEvidenceSource } from '../src/predict/lifecycle-proof.mjs';
test('v2.5.2 resolution evidence cannot point back at the app', () => {
  const app = 'https://kult-fuse.onrender.com/';
  assert.throws(() => checkEvidenceSource('https://kult-fuse.onrender.com/?market=4h6h', app), /points at the app itself/);
  assert.throws(() => checkEvidenceSource('https://www.fuse.example/proof', 'https://fuse.example'), /app itself/);
  assert.throws(() => checkEvidenceSource('https://cdn.fuse.example/shot.png', 'https://fuse.example'), /app itself/);
  assert.equal(checkEvidenceSource('https://www.pyth.network/price-feeds/crypto-sol-usd', app), 'https://www.pyth.network/price-feeds/crypto-sol-usd');
  assert.equal(checkEvidenceSource('https://i.imgur.com/abc.png', app), 'https://i.imgur.com/abc.png');
  assert.throws(() => checkEvidenceSource('http://pyth.network/x', app), /HTTPS/);
});
test('v2.5.2 submission checker runs the evidence check before anything else', async () => {
  const src = await readFile(new URL('../scripts/predict-submission-check.mjs', import.meta.url), 'utf8');
  assert.match(src, /checkEvidenceSource\(input\.resolutionEvidenceUrl, origin\.href\)/);
});
test('v2.5.2 the published devnet event is valid, hosted as Fuse, and finds its market from the vault', async () => {
  const { parseEvents } = await import('../src/predict/events.mjs');
  const [event] = parseEvents(JSON.parse(await readFile(new URL('../events.devnet.json', import.meta.url), 'utf8')));
  assert.equal(event.host, 'Fuse');
  assert.equal(event.hostUrl, null);
  assert.ok(event.vaultPda);
  assert.ok(!event.marketPda, 'no hand-entered market: the page reads it from the vault after launch');
});

// ---- v2.5.3: the proof must belong to the featured event -----------------------------------------
import { checkSameEvent } from '../src/predict/lifecycle-proof.mjs';
import { normalizeEvent } from '../src/predict/events.mjs';
const FEATURED_VAULT = 'Bo9ko8YzgbLrnBZhQG3ioGmiZcnngGjU9eygsTqm3BFY', SMOKE_VAULT = '8dfkGhuEPDxmVWGJLDJb6c8QXf54AXz1kgfh2cYjkGPz';
const EVIDENCE = 'https://i.imgur.com/pyth-sol-usd-2026-12-06T000000Z.png';
const featured = { slug: 'sol-above-200-sunday', title: 'SOL', vaultPda: FEATURED_VAULT, marketPda: null, resolutionEvidenceUrl: EVIDENCE };

test('v2.5.3 the smoke-test proof cannot be attached to the featured event', async () => {
  const smoke = JSON.parse(await readFile(new URL('../predict-lifecycle-smoke-test.json', import.meta.url), 'utf8'));
  assert.equal(smoke.vaultPda, SMOKE_VAULT);
  assert.throws(() => checkSameEvent(featured, { ...smoke, resolutionEvidenceUrl: EVIDENCE }), /not the featured event's vault/);
});

test('v2.5.3 same-event check: vault, market and published evidence must all match', () => {
  const input = { vaultPda: FEATURED_VAULT, marketPda: M, resolutionEvidenceUrl: EVIDENCE };
  assert.deepEqual(checkSameEvent(featured, input), { slug: featured.slug, title: 'SOL', vaultPda: FEATURED_VAULT, resolutionEvidenceUrl: EVIDENCE });
  assert.throws(() => checkSameEvent(null, input), /Featured event not found/);
  assert.throws(() => checkSameEvent({ ...featured, marketPda: OTHER }, input), /not the featured event's market/);
  assert.throws(() => checkSameEvent({ ...featured, resolutionEvidenceUrl: null }, input), /Publish the resolution evidence on the event page/);
  assert.throws(() => checkSameEvent(featured, { ...input, resolutionEvidenceUrl: 'https://i.imgur.com/other.png' }), /differs from the one the event page shows/);
  assert.throws(() => checkSameEvent({ ...featured, vaultPda: null }, input), /not the featured event's vault/);
});

test('v2.5.3 events accept a published https resolution evidence link and nothing else', () => {
  const base = { slug: 'final', title: 'T', rule: 'R', resultSource: { label: 'Pyth', url: 'https://pyth.network' }, vaultPda: FEATURED_VAULT, closesAt: '2026-12-06T00:00:00Z' };
  assert.equal(normalizeEvent(base).resolutionEvidenceUrl, null);
  assert.equal(normalizeEvent({ ...base, resolutionEvidenceUrl: EVIDENCE }).resolutionEvidenceUrl, EVIDENCE);
  assert.throws(() => normalizeEvent({ ...base, resolutionEvidenceUrl: 'http://x.example/a.png' }), /resolutionEvidenceUrl must be a public https url/);
  assert.throws(() => normalizeEvent({ ...base, resolutionEvidenceUrl: 'javascript:alert(1)' }), /resolutionEvidenceUrl/);
});

test('v2.5.3 submission checker requires the featured event slug and runs the same-event check', async () => {
  const src = await readFile(new URL('../scripts/predict-submission-check.mjs', import.meta.url), 'utf8');
  assert.match(src, /PREDICT_EVENT_SLUG/);
  assert.match(src, /checkSameEvent\(\(await getJson\(eventUrl\)\)\.event, input\)/);
  assert.ok(src.indexOf('checkSameEvent(') < src.indexOf('verifyLifecycle({'), 'checked before the onchain lifecycle run');
});

test('v2.5.3 manifest and simulation record agree on the check count', async () => {
  const manifest = JSON.parse(await readFile(new URL('../SUBMISSION_MANIFEST.json', import.meta.url), 'utf8'));
  const record = await readFile(new URL('../docs/LIFECYCLE_SIMULATION.md', import.meta.url), 'utf8');
  const [, passed, total] = record.match(/(\d+)\/(\d+) checks passed/);
  assert.equal(Number(total), manifest.lifecycleSimulation.checks);
  assert.equal(Number(passed), manifest.lifecycleSimulation.passed);
  const [first] = JSON.parse(await readFile(new URL('../events.devnet.json', import.meta.url), 'utf8')).events;
  assert.equal(manifest.featuredEvent.slug, first.slug, 'the manifest features the first event in the catalog');
  assert.equal(manifest.featuredEvent.vaultPda, first.vaultPda);
});
