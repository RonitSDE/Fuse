// Featured event, in two steps, from one strike.
//
//   npm run predict:event -- plan 68
//     Prints the exact environment for `npm run predict:vault:create` (question, target, close times).
//   npm run predict:event -- publish 68 <vaultPda>
//     Writes the event to events.devnet.json (first = featured), points SUBMISSION_MANIFEST.json at it,
//     and validates the catalog. Then upload events.devnet.json to /var/data/events.json.
//   npm run predict:event -- verify 68 <vaultPda>
//     Reads the vault back from devnet and checks question, close times, target and collateral against
//     the catalog entry. Run it before sharing the link. Needs no keypair.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { SCHEDULE, checkVaultMatches, eventQuestion, eventSlug, featuredEvent, parseStrike, vaultDurations } from '../src/predict/featured-event.mjs';
import { parseEvents } from '../src/predict/events.mjs';

const [command, strikeArg, vaultPda] = process.argv.slice(2);
const dubai = iso => new Date(Date.parse(iso) + 4 * 3600e3).toISOString().replace('T', ' ').slice(0, 16) + ' Dubai';

try {
  if (command === 'plan') {
    const strike = parseStrike(strikeArg);
    const { commitDurationSecs, marketDurationSecs } = vaultDurations();
    console.log(`# Question (onchain vault name and event title): ${eventQuestion(strike)}`);
    console.log(`# Backing closes ${dubai(SCHEDULE.backingCloses)} (in ${Math.floor(commitDurationSecs / 3600)}h ${Math.floor(commitDurationSecs % 3600 / 60)}m); trading closes ${dubai(SCHEDULE.tradingCloses)} (${marketDurationSecs}s after).`);
    console.log('# Run these, then: npm run predict:vault:create');
    console.log(`export PREDICT_VAULT_QUESTION='${eventQuestion(strike)}'`); // single quotes: "$68" would expand in bash
    console.log(`export PREDICT_VAULT_TARGET_MUSDC=${SCHEDULE.targetMusdc}`);
    console.log(`export PREDICT_VAULT_COMMIT_END=${SCHEDULE.backingCloses}`);
    console.log(`export PREDICT_MARKET_END=${SCHEDULE.tradingCloses}`);
  } else if (command === 'publish') {
    const event = featuredEvent({ strike: strikeArg, vaultPda });
    const catalog = JSON.parse(await readFile('events.devnet.json', 'utf8'));
    const rest = (catalog.events ?? []).filter(e => e.slug !== event.slug && e.vaultPda !== event.vaultPda);
    const next = { events: [event, ...rest] };
    parseEvents(next); // refuse to write a catalog that would hide every event
    await writeFile('events.devnet.json', JSON.stringify(next, null, 2) + '\n');
    const manifest = JSON.parse(await readFile('SUBMISSION_MANIFEST.json', 'utf8'));
    manifest.featuredEvent = { slug: event.slug, vaultPda: event.vaultPda, marketPda: null, resolutionEvidenceUrl: null };
    await writeFile('SUBMISSION_MANIFEST.json', JSON.stringify(manifest, null, 2) + '\n');
    console.log(`Featured event: /?event=${event.slug}  vault ${event.vaultPda}`);
    console.log('Next: upload events.devnet.json to /var/data/events.json, open the link on a phone, then share it.');
  } else if (command === 'verify') {
    const strike = parseStrike(strikeArg);
    const { Connection, PublicKey } = await import('@solana/web3.js');
    // The PREDICT SDK is installed under apps/predict, not the repo root: load it from there, the
    // same way predict:submission does.
    const requirePredict = createRequire(new URL('../apps/predict/package.json', import.meta.url));
    const { PmAmmClient } = requirePredict('@pm-amm/sdk');
    const { normalizeVault } = await import('../src/predict/vault.mjs');
    const { assertDevnet } = await import('../src/predict/network.mjs');
    const rpc = process.env.PREDICT_DEVNET_RPC || 'https://api.devnet.solana.com';
    if (/mainnet/i.test(rpc)) throw new Error('mainnet refused');
    const conn = new Connection(rpc, 'confirmed');
    await assertDevnet(conn);
    // Read-only client: nothing is signed or sent.
    const client = PmAmmClient.readOnly(conn, new PublicKey('GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y'), new PublicKey('3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ'));
    const account = await client.fetchVault(new PublicKey(vaultPda));
    const vault = account ? normalizeVault({ account, publicKey: vaultPda }) : null;
    const catalog = parseEvents(JSON.parse(await readFile('events.devnet.json', 'utf8')));
    const event = catalog.find(e => e.slug === eventSlug(strike));
    const problems = checkVaultMatches({ vault, strike, event });
    if (problems.length) throw new Error(`vault and event disagree:\n  - ${problems.join('\n  - ')}`);
    console.log(`OK: devnet vault ${vaultPda} matches /?event=${event.slug}`);
    console.log(`  "${vault.name}" · backing closes ${dubai(new Date(vault.commitEndTs * 1000).toISOString())} · trading closes ${dubai(new Date(vault.marketEndTs * 1000).toISOString())} · target ${vault.minTotal} mUSDC`);
    console.log(`  backed so far: ${vault.yesTotal} YES / ${vault.noTotal} NO mUSDC from ${vault.commitCount} commitments`);
  } else {
    throw new Error('Usage: npm run predict:event -- plan <strike> | publish <strike> <vaultPda> | verify <strike> <vaultPda>');
  }
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exit(1);
}
