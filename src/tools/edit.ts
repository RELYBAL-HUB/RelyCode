import { readFile, writeFile } from 'node:fs/promises';
import { createTwoFilesPatch } from 'diff';
import { displayPath, resolveWithinCwd } from './path.js';
import { createSnapshot } from './undo.js';
import type { ToolResult } from './types.js';

export interface EditOptions {
  cwd: string;
  path: string;
  oldString: string;
  newString: string;
  replaceAll?: boolean;
  snapshotsDir?: string;
}

export async function editFile(options: EditOptions): Promise<ToolResult> {
  const { cwd, path: filePath, oldString, newString } = options;
  if (!oldString) throw new Error('oldString must not be empty');
  if (oldString === newString) throw new Error('oldString and newString are identical');
  const absolute = resolveWithinCwd(cwd, filePath);
  const label = displayPath(cwd, absolute);
  const before = await readFile(absolute, 'utf8');
  const occurrences = before.split(oldString).length - 1;
  if (occurrences === 0) {
    return {
      output: `Could not find the exact string in ${label}. Re-read the file and try again.`,
      isError: true,
    };
  }
  if (occurrences > 1 && !options.replaceAll) {
    return {
      output: `Found ${occurrences} matches in ${label}. Provide more context or set replaceAll=true.`,
      isError: true,
    };
  }
  await createSnapshot(absolute, cwd, options.snapshotsDir);
  const after = options.replaceAll
    ? before.split(oldString).join(newString)
    : before.replace(oldString, newString);
  await writeFile(absolute, after, 'utf8');
  const diff = createTwoFilesPatch(label, label, before, after, 'before', 'after', {
    context: 3,
  });
  return {
    output: `Updated ${label} (${occurrences} replacement${occurrences === 1 ? '' : 's'}). Use /undo to revert.`,
    diff,
    changedPath: label,
  };
}

export function formatEditResult(result: ToolResult): string {
  return result.diff ? `${result.output}\n${result.diff}` : result.output;
}
