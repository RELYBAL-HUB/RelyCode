import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  graphifyReport,
  hallmarkReport,
  humanize,
  ponytailReport,
  reaReport,
  scraplingReport,
  skillPrompt,
  SKILLS,
  tasteReport,
} from '../src/tools/skills.js';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'relycode-skills-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  vi.unstubAllGlobals();
});

describe('RelyCode skills', () => {
  it('exposes all ten skills', () => {
    expect(SKILLS).toHaveLength(10);
    expect(SKILLS.map((s) => s.command)).toContain('/graphify');
  });

  it('humanizes plain text locally', () => {
    const result = humanize('We utilize this in order to facilitate a seamless experience!');
    expect(result).not.toMatch(/utilize|facilitate|seamless/);
    expect(result).toMatch(/use/);
    expect(result).not.toContain('!');
  });

  it('finds an export that is never imported', async () => {
    await mkdir(path.join(root, 'src'), { recursive: true });
    await writeFile(path.join(root, 'src', 'a.ts'), 'export const used = 1;\nexport const orphan = 2;\n', 'utf8');
    await writeFile(path.join(root, 'src', 'b.ts'), 'import { used } from "./a";\nconsole.log(used);\n', 'utf8');
    const report = await ponytailReport(root);
    expect(report).toContain('orphan');
    expect(report).not.toMatch(/^- used/m);
  });

  it('detects AI-looking UI patterns', async () => {
    await writeFile(path.join(root, 'page.html'), '<h1>Hello</h1><style>.x{background:linear-gradient(red,blue);transition:all 1s}</style>', 'utf8');
    const report = await hallmarkReport(root);
    expect(report).toContain('gradient');
    expect(report).toContain('transition-all');
  });

  it('builds a mermaid graph from local imports', async () => {
    await mkdir(path.join(root, 'src'), { recursive: true });
    await writeFile(path.join(root, 'src', 'index.ts'), 'import { run } from "./run";\nrun();\n', 'utf8');
    await writeFile(path.join(root, 'src', 'run.ts'), 'export function run() {}\n', 'utf8');
    const report = await graphifyReport(root);
    expect(report).toContain('```mermaid');
    expect(report).toContain('src/index.ts');
    expect(report).toContain('src/run.ts');
    expect(report).toContain('2 nodes');
  });

  it('locates feature code by keyword', async () => {
    await writeFile(path.join(root, 'auth.ts'), 'export function authenticate() {}\n', 'utf8');
    const report = await reaReport(root, 'authenticate user');
    expect(report).toContain('auth.ts');
  });

  it('builds model prompts for prompt skills', () => {
    expect(skillPrompt('/last30days', 'rust 2026')).toContain('rust 2026');
    expect(skillPrompt('/humanizer', 'hello')).toContain('hello');
  });

  it('extracts design signals from a fetched page', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      text: async () => '<html><head><title>Example</title><meta name="theme-color" content="#123456"><link href="https://fonts.googleapis.com/css2?family=Space+Grotesk"></head><body style="color:#abcdef"><h1>Real heading</h1></body></html>',
    }));
    const report = await tasteReport('https://example.com');
    expect(report).toContain('Example');
    expect(report).toContain('Space Grotesk');
    expect(report).toContain('#abcdef');
  });

  it('extracts text from a fetched page', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      text: async () => '<html><body><h1>Headline</h1><p>Body text</p><script>bad()</script></body></html>',
    }));
    const report = await scraplingReport('https://example.com');
    expect(report).toContain('Headline');
    expect(report).toContain('Body text');
    expect(report).not.toContain('bad()');
  });
});
