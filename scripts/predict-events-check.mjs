// Validates an events file before it goes live. One bad entry hides every event, so run this
// before copying the file to PREDICT_EVENTS_FILE.  Usage: npm run predict:events:check [file]
import { readFile } from 'node:fs/promises';
import { parseEvents } from '../src/predict/events.mjs';

const file = process.argv[2] || process.env.PREDICT_EVENTS_FILE || './events.json';
try {
  const raw = await readFile(file, 'utf8');
  const placeholder = raw.match(/"(\w+)":\s*"REPLACE_[A-Z_]*"/);
  if (placeholder) throw new Error(`${placeholder[1]} still holds the example placeholder; paste the real address from predict:vault:create`);
  const events = parseEvents(JSON.parse(raw));
  console.log(`OK ${file}: ${events.length} event(s)`);
  for (const e of events) console.log(`  /?event=${e.slug}  ${e.vaultPda ? 'vault ' + e.vaultPda : 'market ' + e.marketPda}  closes ${new Date(e.closesAt).toISOString()}`);
} catch (error) {
  console.error(`FAIL ${file}: ${error.code === 'ENOENT' ? 'file not found' : error.message}`);
  process.exit(1);
}
