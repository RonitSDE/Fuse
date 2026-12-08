// Regenerate the source integrity list after the final manifest and IDL are committed.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

// Exactly the files a clean checkout or release ZIP contains: tracked plus new, never gitignored
// local material (.env*, demo-assets/, .playwright-cli/), so every line can be verified downstream.
function releaseFiles() {
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' });
  return [...new Set(out.split('\0').filter(Boolean))]
    .filter(f => f !== 'SOURCE_MANIFEST.sha256' && existsSync(f) && !f.endsWith('/.DS_Store'));
}
const paths = releaseFiles().sort();
const lines = await Promise.all(paths.map(async (file) =>
  `${createHash('sha256').update(await fs.readFile(file)).digest('hex')}  ${file}`));
await fs.writeFile('SOURCE_MANIFEST.sha256', lines.join('\n') + '\n');
console.log(`SOURCE_MANIFEST.sha256: ${paths.length} source files`);
