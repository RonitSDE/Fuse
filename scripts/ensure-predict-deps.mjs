// Some tests check Fuse against the official PREDICT SDK, which lives in apps/predict. A fresh clone that
// only ran `npm ci` at the root doesn't have it, so install it once (lockfile-exact) before testing.
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

if (!existsSync('apps/predict/node_modules/@pm-amm/sdk/package.json')) {
  console.log('Installing apps/predict dependencies (PREDICT SDK) for the test suite…');
  execFileSync('npm', ['--prefix', 'apps/predict', 'ci', '--include=dev', '--no-audit', '--no-fund'], { stdio: 'inherit' });
}
