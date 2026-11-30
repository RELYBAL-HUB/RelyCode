import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { findFiles } from './glob.js';

const execFileAsync = promisify(execFile);

export interface SearchMatch {
  file: string;
  line: number;
  text: string;
}

export interface SearchOptions {
  cwd: string;
  pattern: string;
  include?: string;
  maxResults?: number;
  signal?: AbortSignal;
}

function compile(pattern: string): RegExp {
  try {
    return new RegExp(pattern, 'g');
  } catch {
    return new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
  }
}

/** Prefer ripgrep when installed; fall back to a pure-Node walk. */
async function withRipgrep(options: SearchOptions): Promise<SearchMatch[] | null> {
  const args = ['-n', '--no-heading', '--color', 'never'];
  if (options.include) args.push('--glob', options.include);
  args.push('--', options.pattern, '.');
  try {
    const { stdout } = await execFileAsync('rg', args, {
      cwd: options.cwd,
      maxBuffer: 8 * 1024 * 1024,
      signal: options.signal,
      windowsHide: true,
    });
    const matches: SearchMatch[] = [];
    for (const line of stdout.split(/\r?\n/)) {
      if (!line) continue;
      const first = line.indexOf(':');
      const second = line.indexOf(':', first + 1);
      if (first < 0 || second < 0) continue;
      const file = line.slice(0, first);
      const lineNo = Number(line.slice(first + 1, second));
      if (!Number.isFinite(lineNo)) continue;
      matches.push({ file: file.replace(/\\/g, '/'), line: lineNo, text: line.slice(second + 1) });
      if (matches.length >= (options.maxResults ?? 100)) break;
    }
    return matches;
  } catch (error) {
    if (options.signal?.aborted) throw error;
    return null;
  }
}

async function fallbackSearch(options: SearchOptions): Promise<SearchMatch[]> {
  const regex = compile(options.pattern);
  const files = await findFiles({
    cwd: options.cwd,
    pattern: options.include ?? '**/*',
    limit: 2000,
  });
  const matches: SearchMatch[] = [];
  for (const file of files) {
    let content: string;
    try {
      content = await readFile(path.join(options.cwd, file), 'utf8');
    } catch {
      continue;
    }
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      regex.lastIndex = 0;
      if (!regex.test(lines[i]!)) continue;
      matches.push({ file, line: i + 1, text: lines[i]!.trim() });
      if (matches.length >= (options.maxResults ?? 100)) return matches;
    }
  }
  return matches;
}

export async function searchContent(options: SearchOptions): Promise<SearchMatch[]> {
  if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const viaRipgrep = await withRipgrep(options);
  return viaRipgrep ?? fallbackSearch(options);
}

export function formatMatches(matches: SearchMatch[]): string {
  if (matches.length === 0) return 'No matches found.';
  return matches
    .map((match) => `${match.file}:${match.line}: ${match.text}`)
    .join('\n');
}
