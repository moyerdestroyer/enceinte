import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const version = process.argv[2];
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version ?? '')) {
  throw new Error('Usage: npm run version:lib -- 0.1.0');
}
const files = ['packages/enceinte', ...readdirSync('apps', { withFileTypes: true })
  .filter(item => item.isDirectory()).map(item => 'apps/' + item.name)];
for (const workspace of files) {
  const path = workspace + '/package.json';
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  if (manifest.name === 'enceinte') manifest.version = version;
  else if (manifest.dependencies?.enceinte) manifest.dependencies.enceinte = version;
  else continue;
  writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
}
execFileSync(process.execPath, [process.env.npm_execpath, 'install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], { stdio: 'inherit' });
