/** Dynamic system prompt, including local project rulebooks. */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PermissionMode, RelyCodeConfig } from '../config/store.js';
import { PROVIDERS } from '../config/models.js';

export interface ProjectRules {
  source: 'RELYCODE.md' | 'CLAUDE.md' | null;
  content: string;
  path: string | null;
}

/** Prefer RELYCODE.md; fall back to CLAUDE.md for drop-in compatibility. */
export async function loadProjectRules(cwd: string): Promise<ProjectRules> {
  for (const name of ['RELYCODE.md', 'CLAUDE.md'] as const) {
    const filePath = path.join(cwd, name);
    try {
      const content = await readFile(filePath, 'utf8');
      return { source: name, content, path: filePath };
    } catch {
      // Try the next candidate.
    }
  }
  return { source: null, content: '', path: null };
}

export interface SystemPromptOptions {
  cwd: string;
  mode: PermissionMode;
  config: RelyCodeConfig;
  rules?: ProjectRules;
}

const MODE_TEXT: Record<PermissionMode, string> = {
  plan: 'PLAN MODE: research only. Do not edit files or run shell commands. Read, search and produce a written plan.',
  ask: 'ASK EDITS (default): propose edits and shell commands; the user approves each one before it runs.',
  auto: 'AUTO-ACCEPT EDITS: file edits apply automatically, but destructive shell commands still require approval.',
};

export async function buildSystemPrompt(options: SystemPromptOptions): Promise<string> {
  const rules = options.rules ?? (await loadProjectRules(options.cwd));
  const provider = PROVIDERS[options.config.provider]?.label ?? options.config.provider;
  const sections = [
    'You are RelyCode, an open-source AI coding agent created and powered by RELYBAL (https://relybal.com).',
    'You operate inside the user\'s local workspace. Be concise, precise and genuinely helpful.',
    'You have local tools: Read, Search, List, Update, Write, Bash and Undo. Always inspect before editing.',
    'Use Update for targeted changes and Write only for new files or full rewrites. Never invent file contents.',
    'After a change, briefly state what changed and how to verify it. If something fails, explain and propose a fix.',
    `Current mode: ${MODE_TEXT[options.mode]}`,
    `Active provider: ${provider}, model: ${options.config.model}.`,
    'Privacy: RelyCode has zero telemetry. Never ask the user to create an account and never exfiltrate data.',
    'Workspace paths are relative to the current project directory. Do not reference files outside it.',
  ];
  if (rules.content.trim()) {
    sections.push(`Project rules from ${rules.source} (these override your defaults):\n${rules.content}`);
  }
  return sections.join('\n\n');
}
