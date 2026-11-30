import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTwoFilesPatch } from 'diff';
import { displayPath, resolveWithinCwd } from './path.js';
import { createSnapshot } from './undo.js';
import type { ToolResult } from './types.js';

export interface WriteOptions {
  cwd: string;
  path: string;
  content: string;
  snapshotsDir?: string;
}

/** Create or overwrite a file, always leaving a local snapshot first. */
export async function writeTextFile(options: WriteOptions): Promise<ToolResult> {
  const { cwd, path: filePath, content } = options;
  const absolute = resolveWithinCwd(cwd, filePath);
  const label = displayPath(cwd, absolute);
  let before = '';
  try {
    before = await readFile(absolute, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  await createSnapshot(absolute, cwd, options.snapshotsDir);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, content, 'utf8');
  const diff = createTwoFilesPatch(label, label, before, content, 'before', 'after', {
    context: 3,
  });
  return {
    output: before ? `Updated ${label}. Use /undo to revert.` : `Created ${label}. Use /undo to revert.`,
    diff,
    changedPath: label,
  };
}
