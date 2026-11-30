import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { dangerousCommandReason, runBash } from '../src/tools/bash.js';
import { editFile } from '../src/tools/edit.js';
import { findFiles } from '../src/tools/glob.js';
import { searchContent } from '../src/tools/grep.js';
import { readTextFile } from '../src/tools/read.js';
import { authorize } from '../src/tools/registry.js';
import { undoLastSnapshot } from '../src/tools/undo.js';
import { writeTextFile } from '../src/tools/write.js';
import type { ToolDefinition } from '../src/tools/types.js';

let root: string;
let snapshotsDir: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'relycode-tools-'));
  snapshotsDir = path.join(root, '.snapshots');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('edit + undo', () => {
  it('replaces an exact string, returns a diff, and restores from a local snapshot', async () => {
    const file = path.join(root, 'src', 'server.ts');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, 'const port = 3000;\nexport default port;\n', 'utf8');

    const result = await editFile({
      cwd: root,
      path: 'src/server.ts',
      oldString: 'const port = 3000;',
      newString: 'const port = 4000;',
      snapshotsDir,
    });

    expect(result.isError).toBeFalsy();
    expect(result.diff).toContain('-const port = 3000;');
    expect(result.diff).toContain('+const port = 4000;');
    expect(await readFile(file, 'utf8')).toContain('const port = 4000;');

    const undo = await undoLastSnapshot({ cwd: root, snapshotsDir });
    expect(undo.restored).toBe('src/server.ts');
    expect(await readFile(file, 'utf8')).toContain('const port = 3000;');
  });

  it('refuses ambiguous edits unless replaceAll is set', async () => {
    const file = path.join(root, 'dup.txt');
    await writeFile(file, 'alpha alpha', 'utf8');
    const ambiguous = await editFile({
      cwd: root,
      path: 'dup.txt',
      oldString: 'alpha',
      newString: 'beta',
      snapshotsDir,
    });
    expect(ambiguous.isError).toBe(true);
    expect(await readFile(file, 'utf8')).toBe('alpha alpha');

    const replaced = await editFile({
      cwd: root,
      path: 'dup.txt',
      oldString: 'alpha',
      newString: 'beta',
      replaceAll: true,
      snapshotsDir,
    });
    expect(replaced.isError).toBeFalsy();
    expect(await readFile(file, 'utf8')).toBe('beta beta');
  });

  it('undoes a newly created file by deleting it', async () => {
    const result = await writeTextFile({
      cwd: root,
      path: 'generated/new.ts',
      content: 'export const x = 1;\n',
      snapshotsDir,
    });
    expect(result.changedPath).toBe('generated/new.ts');
    const undo = await undoLastSnapshot({ cwd: root, snapshotsDir });
    expect(undo.deleted).toBe('generated/new.ts');
    await expect(readFile(path.join(root, 'generated', 'new.ts'), 'utf8')).rejects.toThrow();
  });

  it('refuses paths outside the workspace', async () => {
    await expect(
      writeTextFile({ cwd: root, path: '../escape.txt', content: 'x', snapshotsDir }),
    ).rejects.toThrow(/outside the workspace/);
  });
});

describe('discovery + search', () => {
  it('ignores node_modules, .git and .gitignore entries', async () => {
    await mkdir(path.join(root, 'src'), { recursive: true });
    await mkdir(path.join(root, 'node_modules'), { recursive: true });
    await mkdir(path.join(root, '.git'), { recursive: true });
    await writeFile(path.join(root, '.gitignore'), 'ignored.log\nbuild/\n', 'utf8');
    await writeFile(path.join(root, 'src', 'app.ts'), 'export const app = 1;\n', 'utf8');
    await writeFile(path.join(root, 'node_modules', 'pkg.js'), 'module', 'utf8');
    await writeFile(path.join(root, '.git', 'config'), 'config', 'utf8');
    await writeFile(path.join(root, 'ignored.log'), 'log', 'utf8');
    await mkdir(path.join(root, 'build'), { recursive: true });
    await writeFile(path.join(root, 'build', 'out.js'), 'out', 'utf8');

    const files = await findFiles({ cwd: root });
    expect(files).toContain('src/app.ts');
    expect(files).not.toContain('node_modules/pkg.js');
    expect(files).not.toContain('.git/config');
    expect(files).not.toContain('ignored.log');
    expect(files).not.toContain('build/out.js');
  });

  it('searches content and returns file:line matches', async () => {
    await writeFile(path.join(root, 'a.ts'), 'const alpha = 1;\nconst beta = 2;\n', 'utf8');
    const matches = await searchContent({ cwd: root, pattern: 'alpha' });
    expect(matches.some((match) => match.file === 'a.ts' && match.line === 1)).toBe(true);
  });

  it('reads files with line numbers and chunking', async () => {
    await writeFile(path.join(root, 'lines.txt'), 'a\nb\nc\nd\ne\n', 'utf8');
    const result = await readTextFile({ cwd: root, path: 'lines.txt', offset: 2, limit: 2 });
    expect(result.totalLines).toBe(5);
    expect(result.content).toContain('2 b');
    expect(result.content).toContain('3 c');
    expect(result.content).not.toContain('4 d');
    expect(result.truncated).toBe(true);
  });
});

describe('bash safety', () => {
  it('blocks destructive commands before execution', () => {
    expect(dangerousCommandReason('rm -rf /')).not.toBeNull();
    expect(dangerousCommandReason('echo hello')).toBeNull();
  });

  it('runs a harmless command in the workspace', async () => {
    const result = await runBash({ command: 'echo relycode-ok', cwd: root, timeoutMs: 5_000 });
    expect(result.output).toContain('relycode-ok');
    expect(result.exitCode).toBe(0);
  });

  it('honours AbortSignal cancellation', async () => {
    const controller = new AbortController();
    const promise = runBash({
      command: 'node -e "setTimeout(() => {}, 5000)"',
      cwd: root,
      signal: controller.signal,
      timeoutMs: 10_000,
    });
    controller.abort();
    const result = await promise;
    expect(result.exitCode).toBe(130);
    expect(result.output).toContain('interrupted');
  });
});

describe('permission gatekeeper', () => {
  const writeTool = {
    name: 'Write',
    risk: 'write',
    label: () => 'Write()',
  } as unknown as ToolDefinition;

  it('denies writes in plan mode', async () => {
    const decision = await authorize(writeTool, { path: 'x' }, {
      mode: 'plan',
      ctx: { cwd: root },
    });
    expect(decision.kind).toBe('no');
  });

  it('auto-approves writes in auto mode', async () => {
    const decision = await authorize(writeTool, { path: 'x' }, {
      mode: 'auto',
      ctx: { cwd: root },
    });
    expect(decision.kind).toBe('yes');
  });

  it('uses the approval handler in ask mode', async () => {
    const decision = await authorize(writeTool, { path: 'x' }, {
      mode: 'ask',
      ctx: { cwd: root },
      handler: async () => ({ kind: 'session' }),
    });
    expect(decision.kind).toBe('session');
  });
});
