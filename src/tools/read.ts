import { readFile, stat } from 'node:fs/promises';
import { displayPath, resolveWithinCwd } from './path.js';

export interface ReadOptions {
  cwd: string;
  path: string;
  offset?: number;
  limit?: number;
}

export interface ReadResult {
  content: string;
  totalLines: number;
  startLine: number;
  truncated: boolean;
  label: string;
}

/** Line-numbered reader with chunking to keep context windows manageable. */
export async function readTextFile({
  cwd,
  path: filePath,
  offset = 1,
  limit = 500,
}: ReadOptions): Promise<ReadResult> {
  const absolute = resolveWithinCwd(cwd, filePath);
  const info = await stat(absolute);
  if (!info.isFile()) throw new Error(`Not a file: ${filePath}`);
  const raw = await readFile(absolute, 'utf8');
  const normalized = raw.replace(/\r\n/g, '\n');
  const allLines = normalized.split('\n');
  if (allLines[allLines.length - 1] === '') allLines.pop();
  const start = Math.max(1, Math.floor(offset));
  const end = Math.min(allLines.length, start + Math.max(1, Math.floor(limit)) - 1);
  const lines: string[] = [];
  for (let i = start; i <= end; i++) {
    lines.push(`${String(i).padStart(Math.max(4, String(end).length), ' ')} ${allLines[i - 1]}`);
  }
  const truncated = end < allLines.length;
  return {
    content: lines.join('\n') + (truncated ? '\n… (use offset to read more)' : ''),
    totalLines: allLines.length,
    startLine: start,
    truncated,
    label: displayPath(cwd, absolute),
  };
}
