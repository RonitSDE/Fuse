// The featured event for submission: one SOL/USDT question, written once from the strike so the
// vault's onchain question, the event page and the resolution rule can never disagree.
//
// Schedule (Dubai = UTC+4): backing closes Mon 7 Dec 12:00 (08:00 UTC), trading closes 20:55
// (16:55 UTC), the result is the Binance SOL/USDT 1-minute candle ending at 21:00 (17:00 UTC).
// The PREDICT program fixes both close times when the vault is created:
//   commit_end = creation + commitDurationSecs;  market_end = commit_end + marketDurationSecs.

export const SCHEDULE = Object.freeze({
  backingCloses: '2026-12-07T08:00:00Z',
  tradingCloses: '2026-12-07T16:55:00Z',
  readingAt: '2026-12-07T17:00:00Z',
  targetMusdc: 20
});

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function parseStrike(value) {
  const text = String(value ?? '').trim().replace(/^\$/, '');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(text)) throw new Error('Strike must be a dollar price like 68 or 68.5 (round the live Binance SOL/USDT price)');
  const strike = Number(text);
  if (!(strike >= 1 && strike <= 5000)) throw new Error('Strike out of range');
  return strike;
}

const dollars = strike => (Number.isInteger(strike) ? `$${strike}` : `$${strike.toFixed(2)}`);

// The onchain vault name (max 64 bytes) and the event title say the same thing.
export function eventQuestion(strike) {
  const question = `Will SOL close above ${dollars(strike)} on Binance at 17:00 UTC on 7 Dec?`;
  if (Buffer.byteLength(question) > 64) throw new Error('Question longer than the 64-byte vault name limit');
  return question;
}

export function eventSlug(strike) {
  return `sol-above-${String(strike).replace('.', '-')}-monday`;
}

export function featuredEvent({ strike, vaultPda }) {
  strike = parseStrike(strike);
  if (!BASE58.test(vaultPda ?? '')) throw new Error('vaultPda must be the address printed by predict:vault:create');
  return {
    slug: eventSlug(strike),
    title: eventQuestion(strike),
    host: 'Fuse',
    rule: `Resolves YES if the close of the Binance SOL/USDT 1-minute candle ending at 17:00:00 UTC (9:00 pm Dubai) on Monday 7 December 2026 is strictly above ${dollars(strike)}${Number.isInteger(strike) ? '.00' : ''}, and NO otherwise. Trading closes at 16:55 UTC. The market creator resolves on PREDICT after 17:00 UTC and links a timestamped screenshot of that candle as the evidence.`,
    resultSource: { label: 'Binance SOL/USDT, 1-minute candles', url: 'https://www.binance.com/en/trade/SOL_USDT?type=spot' },
    vaultPda,
    closesAt: SCHEDULE.tradingCloses,
    nextEventSlug: null
  };
}

// Durations to pass to createVault so the program lands on the schedule's absolute times.
export function vaultDurations({ backingCloses = SCHEDULE.backingCloses, tradingCloses = SCHEDULE.tradingCloses, nowMs = Date.now() } = {}) {
  const commitEnd = Date.parse(backingCloses), marketEnd = Date.parse(tradingCloses);
  if (!Number.isFinite(commitEnd) || !Number.isFinite(marketEnd)) throw new Error('Close times must be ISO timestamps');
  const commitDurationSecs = Math.round((commitEnd - nowMs) / 1000);
  const marketDurationSecs = Math.round((marketEnd - commitEnd) / 1000);
  if (commitDurationSecs < 60) throw new Error('Backing close is less than a minute away (or past): pick a later backing close');
  if (commitDurationSecs > 86400) throw new Error('Backing close is more than 24 h away, the program maximum');
  if (marketDurationSecs < 300) throw new Error('Trading must stay open at least 5 minutes after backing closes');
  return { commitDurationSecs, marketDurationSecs };
}

// Read-back check: the vault as stored on devnet must be the event the page shows. `vault` is the
// normalized account (src/predict/vault.mjs). A few seconds of drift between the creator's clock and
// the chain clock is normal; anything past two minutes means the vault was created with other times.
const MUSDC = '3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ';
export function checkVaultMatches({ vault, strike, event, toleranceSecs = 120 }) {
  strike = parseStrike(strike);
  const problems = [];
  const question = eventQuestion(strike);
  const at = iso => Math.floor(Date.parse(iso) / 1000);
  if (!vault) problems.push('vault not found on devnet');
  else {
    if (vault.name !== question) problems.push(`onchain question is "${vault.name}", expected "${question}"`);
    if (vault.collateralMint !== MUSDC) problems.push('vault collateral is not PREDICT devnet mUSDC');
    if (Math.abs(vault.commitEndTs - at(SCHEDULE.backingCloses)) > toleranceSecs) problems.push(`backing closes ${new Date(vault.commitEndTs * 1000).toISOString()}, expected ${SCHEDULE.backingCloses}`);
    if (Math.abs(vault.marketEndTs - at(SCHEDULE.tradingCloses)) > toleranceSecs) problems.push(`trading closes ${new Date(vault.marketEndTs * 1000).toISOString()}, expected ${SCHEDULE.tradingCloses}`);
    if (vault.minTotal !== SCHEDULE.targetMusdc) problems.push(`backing target is ${vault.minTotal} mUSDC, expected ${SCHEDULE.targetMusdc}`);
  }
  if (!event) problems.push('event is not in the catalog');
  else {
    if (event.vaultPda !== vault?.vaultPda) problems.push('catalog event points at a different vault');
    if (event.title !== question) problems.push('event title differs from the onchain question');
    if (event.closesAt !== new Date(Date.parse(SCHEDULE.tradingCloses)).toISOString()) problems.push('event close time differs from the trading close');
    if (!/strictly above/.test(event.rule) || !event.rule.includes('17:00:00 UTC')) problems.push('event rule is not the published candle rule');
  }
  return problems;
}
