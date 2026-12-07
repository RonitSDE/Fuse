import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, cp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { SCHEDULE, eventQuestion, eventSlug, featuredEvent, parseStrike, vaultDurations } from '../src/predict/featured-event.mjs';
import { normalizeEvent, parseEvents } from '../src/predict/events.mjs';

const VAULT = '9U45ziACBAj7634BZnkBxo2LvXjX37Qva7aiALLaZ3Jf';
const OLD_EVENT = { slug: 'sol-above-200-sunday', title: 'Will SOL close above $200 at 00:00 UTC on Sunday?', host: 'Fuse',
  rule: 'Resolves YES if the Pyth SOL/USD price published at 00:00:00 UTC on Sunday 2026-12-06 is above $200.00, and NO otherwise.',
  resultSource: { label: 'Pyth SOL/USD', url: 'https://www.pyth.network/price-feeds/crypto-sol-usd' },
  vaultPda: 'Bo9ko8YzgbLrnBZhQG3ioGmiZcnngGjU9eygsTqm3BFY', closesAt: '2026-12-06T00:00:00Z', nextEventSlug: null };
const run = promisify(execFile);

test('schedule: backing Mon 12:00, trading 20:55, reading 21:00 Dubai', () => {
  const dubai = iso => new Date(Date.parse(iso) + 4 * 3600e3).toISOString().slice(0, 16);
  assert.equal(dubai(SCHEDULE.backingCloses), '2026-12-07T12:00');
  assert.equal(dubai(SCHEDULE.tradingCloses), '2026-12-07T20:55');
  assert.equal(dubai(SCHEDULE.readingAt), '2026-12-07T21:00');
  assert.equal(SCHEDULE.targetMusdc, 20);
});

test('strike parsing accepts a rounded price and nothing else', () => {
  assert.equal(parseStrike('68'), 68); assert.equal(parseStrike('$68.5'), 68.5); assert.equal(parseStrike(70), 70);
  for (const bad of ['', 'abc', '-5', '68.555', '0', '99999']) assert.throws(() => parseStrike(bad), /Strike/, bad);
});

test('one question for the vault name and the page, within the 64-byte onchain limit', () => {
  for (const s of [9, 68, 68.5, 1234.56]) assert.ok(Buffer.byteLength(eventQuestion(s)) <= 64, eventQuestion(s));
  assert.equal(eventQuestion(68), 'Will SOL close above $68 on Binance at 17:00 UTC on 7 Dec?');
  assert.equal(eventSlug(68.5), 'sol-above-68-5-monday');
  const e = featuredEvent({ strike: '68', vaultPda: VAULT });
  assert.equal(e.title, eventQuestion(68));
  assert.match(e.rule, /1-minute candle ending at 17:00:00 UTC/);
  assert.match(e.rule, /strictly above \$68\.00/);
  assert.equal(e.closesAt, SCHEDULE.tradingCloses);
  assert.ok(!('marketPda' in e), 'market is read from the vault after launch');
  assert.equal(normalizeEvent(e).vaultPda, VAULT);
  assert.throws(() => featuredEvent({ strike: 68, vaultPda: 'REPLACE_ME' }), /vaultPda/);
});

test('durations put commit_end and market_end exactly on the schedule', () => {
  const nowMs = Date.parse('2026-12-06T19:30:00Z');
  const { commitDurationSecs, marketDurationSecs } = vaultDurations({ nowMs });
  const commitEnd = nowMs + commitDurationSecs * 1000, marketEnd = commitEnd + marketDurationSecs * 1000; // program arithmetic
  assert.equal(new Date(commitEnd).toISOString(), '2026-12-07T08:00:00.000Z');
  assert.equal(new Date(marketEnd).toISOString(), '2026-12-07T16:55:00.000Z');
  assert.throws(() => vaultDurations({ nowMs: Date.parse('2026-12-07T07:59:30Z') }), /less than a minute/);
  assert.throws(() => vaultDurations({ nowMs: Date.parse('2026-12-06T07:00:00Z') }), /more than 24 h/);
  assert.throws(() => vaultDurations({ nowMs, tradingCloses: '2026-12-07T08:03:00Z' }), /at least 5 minutes/);
});

test('publish writes the featured event first, keeps the old record, and updates the manifest', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fuse-feat-'));
  // A fixed fixture, not the live catalog: the live one changes when the real event is published.
  await writeFile(path.join(dir, 'events.devnet.json'), JSON.stringify({ events: [OLD_EVENT] }, null, 2));
  await cp(new URL('../SUBMISSION_MANIFEST.json', import.meta.url), path.join(dir, 'SUBMISSION_MANIFEST.json'));
  const script = new URL('../scripts/predict-featured-event.mjs', import.meta.url).pathname;
  const out = await run(process.execPath, [script, 'publish', '68', VAULT], { cwd: dir });
  assert.match(out.stdout, /\?event=sol-above-68-monday/);
  const events = parseEvents(JSON.parse(await readFile(path.join(dir, 'events.devnet.json'), 'utf8')));
  assert.equal(events[0].slug, 'sol-above-68-monday');
  assert.equal(events[1].slug, 'sol-above-200-sunday', 'the earlier event keeps its original wording');
  assert.match(events[1].title, /\$200/);
  const manifest = JSON.parse(await readFile(path.join(dir, 'SUBMISSION_MANIFEST.json'), 'utf8'));
  assert.deepEqual(manifest.featuredEvent, { slug: 'sol-above-68-monday', vaultPda: VAULT, marketPda: null, resolutionEvidenceUrl: null });
  await run(process.execPath, [script, 'publish', '68', VAULT], { cwd: dir }); // re-running doesn't duplicate
  assert.equal(JSON.parse(await readFile(path.join(dir, 'events.devnet.json'), 'utf8')).events.length, 2);
  await assert.rejects(run(process.execPath, [script, 'publish', 'abc', VAULT], { cwd: dir }), e => /Strike/.test(e.stderr));
});

test('plan prints the vault-create environment for the same question', async () => {
  const script = new URL('../scripts/predict-featured-event.mjs', import.meta.url).pathname;
  const env = { ...process.env };
  // Only meaningful before the backing close; after it the plan must refuse rather than print stale times.
  if (Date.now() < Date.parse(SCHEDULE.backingCloses) - 60_000) {
    const { stdout } = await run(process.execPath, [script, 'plan', '68'], { env });
    assert.match(stdout, /export PREDICT_VAULT_QUESTION='Will SOL close above \$68 on Binance at 17:00 UTC on 7 Dec\?'/);
    assert.match(stdout, /export PREDICT_VAULT_TARGET_MUSDC=20/);
    assert.match(stdout, /export PREDICT_VAULT_COMMIT_END=2026-12-07T08:00:00Z/);
    assert.match(stdout, /export PREDICT_MARKET_END=2026-12-07T16:55:00Z/);
  } else {
    await assert.rejects(run(process.execPath, [script, 'plan', '68'], { env }), e => /FAIL/.test(e.stderr));
  }
});

test('the live catalog is valid, and the earlier SOL event (if kept) has its original wording', async () => {
  const { events } = JSON.parse(await readFile(new URL('../events.devnet.json', import.meta.url), 'utf8'));
  parseEvents({ events });
  const old = events.find(e => e.vaultPda === OLD_EVENT.vaultPda);
  if (old) { assert.equal(old.title, OLD_EVENT.title); assert.match(old.rule, /above \$200\.00/); }
});

test('read-back: the devnet vault must match the catalog event exactly', async () => {
  const { checkVaultMatches } = await import('../src/predict/featured-event.mjs');
  const { normalizeVault } = await import('../src/predict/vault.mjs');
  const secs = iso => Math.floor(Date.parse(iso) / 1000);
  const big = n => ({ toString: () => String(n) }); // BN-like, as the SDK returns
  const account = { name: [...Buffer.from(eventQuestion(68)), 0, 0], collateralMint: { toString: () => '3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ' },
    commitEndTs: big(secs(SCHEDULE.backingCloses) + 4), marketEndTs: big(secs(SCHEDULE.tradingCloses) + 4), minTotal: big(20_000_000),
    yesTotal: big(0), noTotal: big(0), launched: false, commitCount: big(0), vaultId: big(1) };
  const vault = normalizeVault({ account, publicKey: VAULT });
  const event = normalizeEvent(featuredEvent({ strike: 68, vaultPda: VAULT }));
  assert.deepEqual(checkVaultMatches({ vault, strike: 68, event }), [], 'a few seconds of clock drift is fine');
  const wrongName = normalizeVault({ account: { ...account, name: [...Buffer.from(eventQuestion(70))] }, publicKey: VAULT });
  assert.match(checkVaultMatches({ vault: wrongName, strike: 68, event }).join(), /onchain question is/);
  const late = normalizeVault({ account: { ...account, commitEndTs: big(secs(SCHEDULE.backingCloses) + 3600) }, publicKey: VAULT });
  assert.match(checkVaultMatches({ vault: late, strike: 68, event }).join(), /backing closes/);
  const target = normalizeVault({ account: { ...account, minTotal: big(50_000_000) }, publicKey: VAULT });
  assert.match(checkVaultMatches({ vault: target, strike: 68, event }).join(), /backing target is 50/);
  assert.match(checkVaultMatches({ vault, strike: 68, event: { ...event, vaultPda: OLD_EVENT.vaultPda } }).join(), /different vault/);
  assert.match(checkVaultMatches({ vault, strike: 68, event: null }).join(), /not in the catalog/);
  assert.match(checkVaultMatches({ vault: null, strike: 68, event }).join(), /not found on devnet/);
});

// End to end: `verify` loads the PREDICT SDK from apps/predict (where it is installed), talks to an
// RPC, decodes a real commitment-vault account and compares it with the catalog.
test('verify runs end to end against an RPC serving the encoded vault', async () => {
  const { createServer } = await import('node:http');
  const { createRequire } = await import('node:module');
  const requirePredict = createRequire(new URL('../apps/predict/package.json', import.meta.url));
  const { PmAmmClient } = requirePredict('@pm-amm/sdk');
  const web3 = requirePredict('@solana/web3.js');
  const PROGRAM = 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y', MINT = '3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ';
  const client = PmAmmClient.readOnly(new web3.Connection('http://127.0.0.1:9'), new web3.PublicKey(PROGRAM), new web3.PublicKey(MINT));
  const bn = requirePredict('bn.js');
  const secs = iso => Math.floor(Date.parse(iso) / 1000);
  const name = Buffer.alloc(64); Buffer.from(eventQuestion(68)).copy(name);
  const zero = web3.PublicKey.default;
  const data = await client.program.coder.accounts.encode('commitmentVault', {
    authority: zero, vaultId: new bn(1), collateralMint: new web3.PublicKey(MINT), name: [...name],
    commitEndTs: new bn(secs(SCHEDULE.backingCloses) + 3), marketEndTs: new bn(secs(SCHEDULE.tradingCloses) + 3),
    yesTotal: new bn(6_000_000), noTotal: new bn(4_000_000), commitCount: 3, minTotal: new bn(20_000_000), launched: false,
    winningPriceBps: 0, market: zero, lpPosition: zero, bump: 255, launchExcessYes: new bn(0), launchExcessNo: new bn(0), reserved: Array(16).fill(0)
  });
  const server = createServer((req, res) => {
    let body = ''; req.on('data', c => { body += c; }); req.on('end', () => {
      const calls = [].concat(JSON.parse(body));
      const answer = ({ id, method }) => ({ jsonrpc: '2.0', id, result:
        method === 'getGenesisHash' ? 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'
        : method === 'getAccountInfo' ? { context: { slot: 1 }, value: { data: [Buffer.from(data).toString('base64'), 'base64'], executable: false, lamports: 3_000_000, owner: PROGRAM, rentEpoch: 0, space: data.length } }
        : null });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(Array.isArray(JSON.parse(body)) ? calls.map(answer) : answer(calls[0])));
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'fuse-verify-'));
    await writeFile(path.join(dir, 'events.devnet.json'), JSON.stringify({ events: [featuredEvent({ strike: 68, vaultPda: VAULT })] }));
    const script = new URL('../scripts/predict-featured-event.mjs', import.meta.url).pathname;
    const env = { ...process.env, PREDICT_DEVNET_RPC: `http://127.0.0.1:${server.address().port}` };
    const ok = await run(process.execPath, [script, 'verify', '68', VAULT], { cwd: dir, env });
    assert.match(ok.stdout, /OK: devnet vault .* matches \/\?event=sol-above-68-monday/);
    assert.match(ok.stdout, /backed so far: 6 YES \/ 4 NO mUSDC from 3 commitments/);
    await assert.rejects(run(process.execPath, [script, 'verify', '70', VAULT], { cwd: dir, env }),
      e => /onchain question is "Will SOL close above \$68/.test(e.stderr) && /event is not in the catalog/.test(e.stderr));
  } finally { server.close(); }
});
