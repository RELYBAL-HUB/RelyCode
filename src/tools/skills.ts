/**
 * RelyCode skills — original implementations inspired by popular community
 * Claude Code skills. No third-party source code is copied or imported.
 *
 * Local skills analyze files with the existing sandbox-aware tools. Network
 * skills use plain fetch and never contact a RELYBAL server.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { findFiles } from './glob.js';
import { searchContent } from './grep.js';

export interface SkillInfo {
  number: number;
  command: string;
  name: string;
  description: string;
  kind: 'local' | 'prompt' | 'network';
}

export const SKILLS: SkillInfo[] = [
  { number: 1, command: '/ponytail', name: 'Ponytail', description: 'Find code you do not need', kind: 'local' },
  { number: 2, command: '/hallmark', name: 'Hallmark', description: 'Find AI-looking UI patterns', kind: 'local' },
  { number: 3, command: '/last30days', name: 'Last 30 Days', description: 'Research a topic from recent sources', kind: 'prompt' },
  { number: 4, command: '/humanizer', name: 'Humanizer', description: 'Rewrite text to sound human', kind: 'prompt' },
  { number: 5, command: '/impeccable', name: 'Impeccable', description: 'Fix AI-looking frontends', kind: 'prompt' },
  { number: 6, command: '/rea', name: 'REA', description: 'Explain how a feature is built', kind: 'local' },
  { number: 7, command: '/graphify', name: 'Graphify', description: 'Map the project as a queryable graph', kind: 'local' },
  { number: 8, command: '/taste', name: 'Taste', description: 'Extract design taste from a website', kind: 'network' },
  { number: 9, command: '/scrapling', name: 'Scrapling', description: 'Fetch and extract web page text', kind: 'network' },
  { number: 10, command: '/diagram', name: 'Diagram Design', description: 'Draw clean diagrams in your brand', kind: 'prompt' },
];

function safeFiles(files: string[]): string[] {
  return files.filter((file) => !file.includes('..') && !path.isAbsolute(file));
}

async function readSome(cwd: string, files: string[], limit = 300): Promise<Array<{ file: string; text: string }>> {
  const out: Array<{ file: string; text: string }> = [];
  for (const file of files.slice(0, limit)) {
    try {
      out.push({ file, text: await readFile(path.join(cwd, file), 'utf8') });
    } catch {
      // Skip unreadable files.
    }
  }
  return out;
}

/** Find exports that are never imported, plus files nobody references. */
export async function ponytailReport(cwd: string): Promise<string> {
  const files = safeFiles(await findFiles({ cwd, limit: 400 }));
  const docs = await readSome(cwd, files.filter((file) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file)));
  const exports = new Map<string, string[]>();
  const imported = new Set<string>();
  const referenced = new Set<string>();

  for (const { file, text } of docs) {
    for (const match of text.matchAll(/export\s+(?:default\s+)?(?:const|function|class|let|var|type|interface|enum)\s+([A-Za-z0-9_$]+)/g)) {
      const name = match[1]!;
      exports.set(name, [...(exports.get(name) ?? []), file]);
    }
    for (const match of text.matchAll(/export\s*\{([^}]+)\}/g)) {
      for (const raw of match[1]!.split(',')) {
        const name = raw.trim().split(/\s+as\s+/).pop()?.trim();
        if (name && /^[A-Za-z0-9_$]+$/.test(name)) exports.set(name, [...(exports.get(name) ?? []), file]);
      }
    }
    for (const match of text.matchAll(/import[^;]*?\{([^}]+)\}[^;]*?from\s*['"][^'"]+['"]/g)) {
      for (const raw of match[1]!.split(',')) {
        const name = raw.trim().split(/\s+as\s+/)[0]?.trim();
        if (name) imported.add(name);
      }
    }
    for (const match of text.matchAll(/import\s+([A-Za-z0-9_$]+)\s+from/g)) imported.add(match[1]!);
    for (const match of text.matchAll(/from\s*['"]([^'"]+)['"]/g)) {
      const target = match[1]!;
      const base = path.basename(target).replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/, '');
      referenced.add(base);
    }
  }

  const unused = [...exports.entries()]
    .filter(([name]) => !imported.has(name))
    .map(([name, owners]) => `${name} (${owners.join(', ')})`);
  const deadFiles = files.filter((file) => {
    const base = path.basename(file).replace(/\.[^.]+$/, '');
    return !referenced.has(base) && !/^(index|main|cli|app)$/i.test(base);
  });

  const lines = ['Ponytail report', '', 'Exports never imported:', ...(unused.length ? unused.map((x) => `- ${x}`) : ['- none found']), '', 'Files not referenced by any import:', ...(deadFiles.length ? deadFiles.slice(0, 40).map((x) => `- ${x}`) : ['- none found']), '', 'Review before deleting. Dynamic imports and re-exports can produce false positives.'];
  return lines.join('\n');
}

/** Report common AI-interface tells in HTML/CSS/JSX files. */
export async function hallmarkReport(cwd: string): Promise<string> {
  const files = safeFiles(await findFiles({ cwd, limit: 400 }));
  const docs = await readSome(cwd, files.filter((file) => /\.(html|css|jsx|tsx|js|ts|astro|vue)$/.test(file)));
  const patterns: Array<[string, RegExp, string]> = [
    ['gradient', /gradient\(/i, 'Replace decorative hue gradients with one flat surface'],
    ['glow', /box-shadow:[^;]*(?:0\s+0|blur\()/i, 'Remove colored glow shadows'],
    ['transition-all', /transition:\s*all|transition-all/, 'Name the properties you animate'],
    ['looping motion', /animate-(?:pulse|ping|bounce|spin)/, 'Remove motion that loops without meaning'],
    ['emoji label', /[\u{1F300}-\u{1FAFF}]/u, 'Use a line icon instead of an emoji'],
    ['uppercase tracked label', /letter-spacing:\s*(?:0\.[12]|2px|3px)/i, 'Use sentence case for labels'],
    ['generic font', /font-family:\s*['"]?Inter['"]?/i, 'Choose a typeface with character or use the system stack'],
    ['exclamation copy', /!{1,2}/, 'Remove hype punctuation from interface copy'],
  ];
  const hits: string[] = [];
  for (const { file, text } of docs) {
    text.split(/\r?\n/).forEach((line, index) => {
      for (const [label, regex, advice] of patterns) {
        if (regex.test(line)) hits.push(`${file}:${index + 1} [${label}] ${advice}`);
      }
    });
  }
  return [
    'Hallmark report',
    '',
    ...(hits.length ? hits.slice(0, 80) : ['No common AI-interface patterns found.']),
    '',
    `Scanned ${docs.length} files.`,
  ].join('\n');
}

/** Lightweight local rewrite pass. The prompt version uses the model for full prose. */
export function humanize(text: string): string {
  const rules: Array<[RegExp, string]> = [
    [/\butilize\b/gi, 'use'],
    [/\bleverage\b/gi, 'use'],
    [/\bfacilitate\b/gi, 'help'],
    [/\bin order to\b/gi, 'to'],
    [/\bat the end of the day\b/gi, 'ultimately'],
    [/\bdelve into\b/gi, 'explore'],
    [/\bseamless(?:ly)?\b/gi, 'smooth'],
    [/\brobust\b/gi, 'reliable'],
    [/\bcutting-edge\b/gi, 'modern'],
    [/\bgame-changing\b/gi, 'important'],
    [/\bIt is important to note that\b/gi, ''],
    [/\bFurthermore,?\b/gi, 'Also,'],
    [/\bMoreover,?\b/gi, 'Also,'],
    [/\bHowever,?\b/gi, 'But'],
    [/\bIn conclusion,?\b/gi, ''],
    [/!+/g, '.'],
    [/[ \t]{2,}/g, ' '],
  ];
  let out = String(text || '');
  for (const [regex, replacement] of rules) out = out.replace(regex, replacement);
  return out.replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, '');
}

/** Explain where a feature is likely implemented. */
export async function reaReport(cwd: string, feature: string): Promise<string> {
  const terms = feature.trim().split(/\s+/).filter(Boolean).slice(0, 3);
  if (!terms.length) return 'Give REA a feature name, for example: /rea user authentication';
  const matches: string[] = [];
  for (const term of terms) {
    const found = await searchContent({ cwd, pattern: term, maxResults: 25 });
    for (const hit of found) matches.push(`${hit.file}:${hit.line} ${hit.text.trim()}`);
  }
  const files = safeFiles(await findFiles({ cwd, limit: 200 }));
  const entries = files.filter((file) => /^(src\/)?(index|main|app|server)\.(ts|tsx|js|jsx)$|package\.json$|Cargo\.toml$|go\.mod$/.test(file));
  return [
    `REA report for "${feature}"`,
    '',
    'Entry points:',
    ...(entries.length ? entries.slice(0, 10).map((x) => `- ${x}`) : ['- none detected']),
    '',
    'Relevant locations:',
    ...(matches.length ? matches.slice(0, 40).map((x) => `- ${x}`) : ['- no direct matches; try another term']),
    '',
    'Read the entry points first, then follow imports into the matched locations.',
  ].join('\n');
}

/** Build a small Mermaid dependency graph from imports. */
export async function graphifyReport(cwd: string): Promise<string> {
  const files = safeFiles(await findFiles({ cwd, limit: 400 })).filter((file) => /\.(ts|tsx|js|jsx|mjs|cjs|py)$/.test(file));
  const docs = await readSome(cwd, files);
  const known = new Set(files);
  const edges: Array<[string, string]> = [];

  const resolveTarget = (from: string, target: string): string | null => {
    if (!target.startsWith('.')) return null;
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), target));
    const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${path.posix.join(base, 'index.ts')}`, `${path.posix.join(base, 'index.tsx')}`];
    return candidates.find((candidate) => known.has(candidate)) ?? null;
  };

  for (const { file, text } of docs) {
    const targets: string[] = [];
    for (const match of text.matchAll(/(?:from\s*|require\(|import\s*\(|import\s+)['"]([^'"]+)['"]/g)) targets.push(match[1]!);
    for (const target of targets) {
      const resolved = resolveTarget(file, target);
      if (resolved && resolved !== file) edges.push([file, resolved]);
    }
  }

  const nodes = new Set<string>();
  edges.forEach(([a, b]) => { nodes.add(a); nodes.add(b); });
  const id = (file: string) => `n${[...nodes].indexOf(file)}`;
  const lines = ['```mermaid', 'graph TD'];
  if (!nodes.size) lines.push('  n0["no internal imports found"]');
  nodes.forEach((node) => lines.push(`  ${id(node)}["${node}"]`));
  edges.slice(0, 80).forEach(([a, b]) => lines.push(`  ${id(a)} --> ${id(b)}`));
  lines.push('```');
  return ['Graphify report', '', ...lines, '', `${nodes.size} nodes, ${edges.length} internal edges.`].join('\n');
}

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Extract real design signals from a public page. */
export async function tasteReport(url: string): Promise<string> {
  if (!/^https?:\/\//i.test(url)) return 'Give Taste a full URL, for example: /taste https://example.com';
  const html = await fetchText(url);
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? '(none)';
  const theme = /name=["']theme-color["'][^>]*content=["']([^"']+)/i.exec(html)?.[1] ?? null;
  const fonts = /fonts\.googleapis\.com\/css2\?family=([^"'&]+)/i.exec(html)?.[1]?.replace(/\+/g, ' ') ?? null;
  const colors = [...new Set((html.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) ?? []).map((c) => c.toLowerCase()))].slice(0, 12);
  const headings = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi)].slice(0, 5).map((m) => m[1]!.replace(/<[^>]+>/g, '').trim()).filter(Boolean);
  const families = [...new Set((html.match(/font-family:\s*([^;}"']+)/gi) ?? []).map((m) => m.replace(/font-family:\s*/i, '').trim()))].slice(0, 5);
  return [
    `Taste report for ${url}`,
    '',
    `Title: ${title}`,
    theme ? `Theme color: ${theme}` : 'Theme color: not declared',
    fonts ? `Google font: ${fonts}` : 'Google font: not detected',
    `Font stacks: ${families.length ? families.join(' | ') : 'not detected'}`,
    `Colors found: ${colors.length ? colors.join(', ') : 'none'}`,
    `Headings: ${headings.length ? headings.join(' | ') : 'none'}`,
    '',
    'Use these as cues, not as a license to copy the site. Keep your own content and brand.',
  ].join('\n');
}

/** Minimal, honest web text extractor. */
export async function scraplingReport(url: string, selector?: string): Promise<string> {
  if (!/^https?:\/\//i.test(url)) return 'Give Scrapling a full URL, for example: /scrapling https://example.com';
  const html = await fetchText(url);
  let source = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  if (selector && /^[a-z][a-z0-9-]*$/i.test(selector)) {
    const found = [...source.matchAll(new RegExp(`<${selector}\\b[^>]*>([\\s\\S]*?)<\\/${selector}>`, 'gi'))].map((m) => m[1]!);
    source = found.join('\n');
  }
  const text = source
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]{2,}/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 200)
    .join('\n');
  return [`Scrapling report for ${url}`, '', text || 'No text extracted.', '', `Extracted ${text.length} characters.`].join('\n');
}

/** Prompt templates for the model-backed skills. */
export function skillPrompt(command: string, topic: string): string {
  const t = topic.trim();
  switch (command) {
    case '/last30days':
      return `Research "${t || 'this topic'}" using only information you can verify from recent public sources. If you cannot access the web, say so plainly and ask the user for links. Structure: what changed, why it matters, what to do next, and sources. Do not invent dates or numbers.`;
    case '/humanizer':
      return `Rewrite the following text so it sounds like a real person wrote it. Keep the meaning exactly. Remove buzzwords, vary sentence length, use plain verbs, and do not add hype. Return only the rewritten text.\n\n${t}`;
    case '/impeccable':
      return `Review the following frontend code for AI-looking patterns: generic gradients, glows, emoji labels, uppercase tracked labels, uniform card grids, bouncy motion, and filler copy. Give a short list of specific fixes with exact before/after snippets. Do not rewrite the whole file.\n\n${t}`;
    case '/diagram':
      return `Create a clean Mermaid diagram for: ${t || 'the current project'}. Use the project's existing color and type conventions when stated. Keep node labels short. Return only the Mermaid code block and one sentence explaining it.`;
    case '/hallmark':
      return `Audit this page for the tells of AI-generated design and propose quiet, specific replacements. ${t}`;
    default:
      return `${command} ${t}`.trim();
  }
}
