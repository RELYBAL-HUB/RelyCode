import { readFile } from 'node:fs/promises';
import path from 'node:path';
import fastGlob from 'fast-glob';
import ignore from 'ignore';

const ALWAYS_IGNORE = [
  'node_modules/**',
  '.git/**',
  'dist/**',
  'build/**',
  'out/**',
  'coverage/**',
  '.next/**',
  '.cache/**',
  '.turbo/**',
  'vendor/**',
  '*.lock',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
];

/** Read .gitignore (and nested ones) so searches respect the project's rules. */
export async function loadIgnorePatterns(cwd: string): Promise<string[]> {
  const patterns = [...ALWAYS_IGNORE];
  const gitignorePaths = await fastGlob(['**/.gitignore', '.gitignore'], {
    cwd,
    onlyFiles: true,
    dot: true,
    ignore: ['node_modules/**', '.git/**'],
  });
  for (const relative of gitignorePaths) {
    try {
      const text = await readFile(path.join(cwd, relative), 'utf8');
      const base = path.dirname(relative);
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#') || line.startsWith('!')) continue;
        patterns.push(base === '.' ? line : `${base.replace(/\\/g, '/')}/${line}`);
      }
    } catch {
      // A missing/unreadable .gitignore must not break discovery.
    }
  }
  return patterns;
}

export interface FindFilesOptions {
  cwd: string;
  pattern?: string;
  limit?: number;
}

/** Fast file discovery that honours .gitignore files. */
export async function findFiles({
  cwd,
  pattern = '**/*',
  limit = 400,
}: FindFilesOptions): Promise<string[]> {
  const patterns = await loadIgnorePatterns(cwd);
  // `ignore` ships a CommonJS default export; NodeNext's ESM interop types it
  // as a namespace, so narrow it at the boundary.
  const createIgnore = ignore as unknown as () => {
    add: (values: string[]) => { ignores: (value: string) => boolean };
  };
  const matcher = createIgnore().add(patterns);
  const candidates = await fastGlob([pattern], {
    cwd,
    onlyFiles: true,
    dot: false,
    ignore: patterns,
    followSymbolicLinks: false,
  });
  return candidates
    .filter((file) => !matcher.ignores(file))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, limit);
}

/** Default file list used by `@` autocomplete. */
export async function listRepoFiles(cwd: string, limit = 500): Promise<string[]> {
  return findFiles({ cwd, limit });
}
