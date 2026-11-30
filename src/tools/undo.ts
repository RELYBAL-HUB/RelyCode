/**
 * Local snapshot manager used by `/undo`.
 *
 * Snapshots are plain JSON files under `~/.relycode/snapshots/`. Nothing is
 * uploaded and nothing is shared between machines.
 */

import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getSnapshotsDir } from '../config/store.js';
import { displayPath, resolveWithinCwd } from './path.js';

export interface Snapshot {
  id: string;
  path: string;
  absolutePath: string;
  /** null means the file did not exist before the edit (undo will delete it). */
  content: string | null;
  createdAt: string;
}

export function snapshotsDirFor(override?: string): string {
  return override ? path.resolve(override) : getSnapshotsDir();
}

export async function createSnapshot(
  absolutePath: string,
  cwd: string,
  snapshotsDirOverride?: string,
): Promise<Snapshot> {
  const dir = snapshotsDirFor(snapshotsDirOverride);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  let content: string | null = null;
  try {
    content = await readFile(absolutePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const snapshot: Snapshot = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`,
    path: displayPath(cwd, absolutePath),
    absolutePath: path.resolve(absolutePath),
    content,
    createdAt: new Date().toISOString(),
  };
  await writeFile(path.join(dir, `${snapshot.id}.json`), JSON.stringify(snapshot, null, 2), {
    mode: 0o600,
  });
  return snapshot;
}

export async function listSnapshots(snapshotsDirOverride?: string): Promise<Snapshot[]> {
  const dir = snapshotsDirFor(snapshotsDirOverride);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const snapshots: Snapshot[] = [];
  for (const name of names.filter((entry) => entry.endsWith('.json')).sort()) {
    try {
      const parsed = JSON.parse(await readFile(path.join(dir, name), 'utf8')) as Snapshot;
      if (parsed?.absolutePath && 'content' in parsed) snapshots.push(parsed);
    } catch {
      // Ignore a damaged snapshot; it must never prevent other restores.
    }
  }
  return snapshots;
}

export interface UndoResult {
  restored?: string;
  deleted?: string;
  message: string;
}

/** Restore the most recent snapshot. Optionally restrict to one path. */
export async function undoLastSnapshot(options: {
  cwd: string;
  targetPath?: string;
  snapshotsDir?: string;
}): Promise<UndoResult> {
  const snapshots = await listSnapshots(options.snapshotsDir);
  let target: Snapshot | undefined = snapshots[snapshots.length - 1];
  if (options.targetPath) {
    const wanted = resolveWithinCwd(options.cwd, options.targetPath);
    target = [...snapshots].reverse().find((item) => item.absolutePath === wanted);
  }
  if (!target) return { message: 'Nothing to undo — no local snapshots found.' };
  const { writeFile, unlink: removeFile, mkdir: makeDir } = await import('node:fs/promises');
  if (target.content === null) {
    await removeFile(target.absolutePath).catch(() => undefined);
  } else {
    await makeDir(path.dirname(target.absolutePath), { recursive: true });
    await writeFile(target.absolutePath, target.content, 'utf8');
  }
  await unlink(path.join(snapshotsDirFor(options.snapshotsDir), `${target.id}.json`)).catch(
    () => undefined,
  );
  return target.content === null
    ? { deleted: target.path, message: `Undid creation of ${target.path}.` }
    : { restored: target.path, message: `Restored ${target.path} from local snapshot.` };
}

export async function clearSnapshots(snapshotsDirOverride?: string): Promise<number> {
  const dir = snapshotsDirFor(snapshotsDirOverride);
  const snapshots = await listSnapshots(snapshotsDirOverride);
  await Promise.all(
    snapshots.map((snapshot) =>
      unlink(path.join(dir, `${snapshot.id}.json`)).catch(() => undefined),
    ),
  );
  return snapshots.length;
}
