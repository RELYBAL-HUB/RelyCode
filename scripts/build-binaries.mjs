/**
 * Build self-contained RelyCode executables with Bun's single-file compiler.
 *
 * Requires Bun >= 1.1: https://bun.sh/install
 *   npm run build:binaries
 *
 * Output: dist/bin/relycode-win-x64.exe, relycode-macos-arm64,
 *         relycode-macos-x64, relycode-linux-x64
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'dist', 'bin');
mkdirSync(outDir, { recursive: true });

const version = spawnSync('bun', ['--version'], { encoding: 'utf8', cwd: root });
if (version.error || version.status !== 0) {
  console.error('Bun is required to compile standalone binaries. Install it from https://bun.sh/install');
  process.exit(1);
}
console.log(`Using ${version.stdout.trim()}`);

const targets = [
  ['bun-windows-x64', 'relycode-win-x64.exe'],
  ['bun-macos-arm64', 'relycode-macos-arm64'],
  ['bun-macos-x64', 'relycode-macos-x64'],
  ['bun-linux-x64', 'relycode-linux-x64'],
];

let failed = false;
for (const [target, name] of targets) {
  const outfile = path.join(outDir, name);
  console.log(`\nCompiling ${name} (${target})…`);
  const result = spawnSync(
    'bun',
    ['build', '--compile', '--minify', `--target=${target}`, path.join(root, 'src', 'index.tsx'), '--outfile', outfile],
    { stdio: 'inherit', cwd: root },
  );
  if (result.status !== 0) failed = true;
}

if (failed) {
  console.error('\nAt least one binary failed to compile.');
  process.exit(1);
}
console.log(`\nDone. Binaries are in ${outDir}`);
