/**
 * Tool definitions and the permission gatekeeper.
 *
 * Every mutating tool passes through `authorize` before it can touch disk or
 * spawn a process. Plan mode is strictly read-only.
 */

import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { runBash, bashLabel, dangerousCommandReason } from './bash.js';
import { editFile } from './edit.js';
import { findFiles } from './glob.js';
import { formatMatches, searchContent } from './grep.js';
import { readTextFile } from './read.js';
import { undoLastSnapshot } from './undo.js';
import { writeTextFile } from './write.js';
import type {
  ApprovalDecision,
  ApprovalGateOptions,
  ToolContext,
  ToolDefinition,
  ToolResult,
} from './types.js';

const Denied = (message: string): ToolResult => ({ output: message, isError: true });

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'Read',
    description:
      'Read a file with line numbers. Use offset/limit to page through large files. Paths are relative to the workspace.',
    risk: 'read',
    schema: z.object({
      path: z.string().describe('Relative path to the file'),
      offset: z.number().int().positive().optional().describe('First line to read (1-based)'),
      limit: z.number().int().positive().optional().describe('Maximum number of lines'),
    }),
    label: (args) => `Read(${String(args.path)})`,
    execute: async (args, ctx) => {
      const result = await readTextFile({
        cwd: ctx.cwd,
        path: String(args.path),
        offset: args.offset as number | undefined,
        limit: args.limit as number | undefined,
      });
      return { output: `${result.label}:\n${result.content}` };
    },
  },
  {
    name: 'Search',
    description: 'Search file contents with ripgrep/regex. Returns file:line:content matches.',
    risk: 'read',
    schema: z.object({
      pattern: z.string().describe('Regex or literal pattern'),
      include: z.string().optional().describe('Optional glob, e.g. "*.ts"'),
    }),
    label: (args) => `Search(pattern: "${String(args.pattern)}")`,
    execute: async (args, ctx) => {
      const matches = await searchContent({
        cwd: ctx.cwd,
        pattern: String(args.pattern),
        include: args.include as string | undefined,
        signal: ctx.signal,
      });
      return { output: formatMatches(matches) };
    },
  },
  {
    name: 'List',
    description: 'List repository files, respecting .gitignore. Supports a glob pattern.',
    risk: 'read',
    schema: z.object({
      pattern: z.string().optional().describe('Optional glob such as "src/**/*.ts"'),
    }),
    label: (args) => (args.pattern ? `List(${String(args.pattern)})` : 'List(.)'),
    execute: async (args, ctx) => {
      const files = await findFiles({
        cwd: ctx.cwd,
        pattern: (args.pattern as string | undefined) ?? '**/*',
      });
      return { output: files.length ? files.join('\n') : 'No files found.' };
    },
  },
  {
    name: 'Update',
    description:
      'Replace an exact string in a file. Prefer small, unique old_string values. A local snapshot is saved before writing.',
    risk: 'write',
    schema: z.object({
      path: z.string().describe('Relative path to the file'),
      old_string: z.string().describe('Exact text to replace'),
      new_string: z.string().describe('Replacement text'),
      replace_all: z.boolean().optional().describe('Replace every occurrence'),
    }),
    label: (args) => `Update(${String(args.path)})`,
    execute: async (args, ctx) =>
      editFile({
        cwd: ctx.cwd,
        path: String(args.path),
        oldString: String(args.old_string),
        newString: String(args.new_string),
        replaceAll: args.replace_all as boolean | undefined,
        snapshotsDir: ctx.snapshotsDir,
      }),
  },
  {
    name: 'Write',
    description: 'Create or overwrite a file. A local snapshot is saved before writing.',
    risk: 'write',
    schema: z.object({
      path: z.string().describe('Relative path to the file'),
      content: z.string().describe('Full file content'),
    }),
    label: (args) => `Write(${String(args.path)})`,
    execute: async (args, ctx) =>
      writeTextFile({
        cwd: ctx.cwd,
        path: String(args.path),
        content: String(args.content),
        snapshotsDir: ctx.snapshotsDir,
      }),
  },
  {
    name: 'Bash',
    description:
      'Run a shell command inside the workspace. Destructive commands are blocked; long-running commands time out.',
    risk: 'shell',
    schema: z.object({
      command: z.string().describe('Shell command to execute'),
    }),
    label: (args) => `Bash(${bashLabel(String(args.command))})`,
    execute: async (args, ctx) =>
      runBash({
        command: String(args.command),
        cwd: ctx.cwd,
        signal: ctx.signal,
      }),
  },
  {
    name: 'Undo',
    description: 'Restore the most recent local snapshot, optionally for a specific file.',
    risk: 'write',
    schema: z.object({
      target_path: z.string().optional().describe('File to restore; defaults to the latest edit'),
    }),
    label: (args) => (args.target_path ? `Undo(${String(args.target_path)})` : 'Undo()'),
    execute: async (args, ctx) => {
      const result = await undoLastSnapshot({
        cwd: ctx.cwd,
        targetPath: args.target_path as string | undefined,
        snapshotsDir: ctx.snapshotsDir,
      });
      return { output: result.message };
    },
  },
];

export function getTool(name: string): ToolDefinition | undefined {
  return TOOL_DEFINITIONS.find((item) => item.name === name);
}

export function buildPreview(toolDefinition: ToolDefinition, args: Record<string, unknown>): string {
  if (toolDefinition.name === 'Update') {
    const before = String(args.old_string ?? '');
    const after = String(args.new_string ?? '');
    return [
      `${String(args.path)}`,
      `- ${before.split('\n')[0] ?? ''}`,
      `+ ${after.split('\n')[0] ?? ''}`,
    ].join('\n');
  }
  if (toolDefinition.name === 'Write') {
    return `${String(args.path)} (${String(args.content ?? '').length} chars)`;
  }
  if (toolDefinition.name === 'Bash') {
    return bashLabel(String(args.command ?? ''));
  }
  return toolDefinition.label(args);
}

/** Ask the user (or apply session/plan policy) before a risky tool runs. */
export async function authorize(
  toolDefinition: ToolDefinition,
  args: Record<string, unknown>,
  options: ApprovalGateOptions,
): Promise<ApprovalDecision> {
  if (toolDefinition.risk === 'read') return { kind: 'yes' };
  const key = `${toolDefinition.name}:${JSON.stringify(args)}`;
  const approved = options.sessionApproved ?? new Set<string>();
  if (approved.has(key)) return { kind: 'session' };
  if (options.mode === 'plan') {
    return {
      kind: 'no',
      correction: 'Plan mode is read-only. Switching is required before edits or shell commands.',
    };
  }
  if (options.mode === 'auto' && toolDefinition.risk === 'write') return { kind: 'yes' };
  if (toolDefinition.risk === 'shell') {
    const reason = dangerousCommandReason(String(args.command ?? ''));
    if (reason) return { kind: 'no', correction: `Blocked dangerous command (${reason}).` };
  }
  if (!options.handler) {
    return { kind: 'no', correction: 'No approval handler is available in this session.' };
  }
  return options.handler({
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    tool: toolDefinition.name,
    args,
    preview: buildPreview(toolDefinition, args),
    risk: toolDefinition.risk,
  });
}

export async function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
  gate?: ApprovalGateOptions,
): Promise<ToolResult> {
  const definition = getTool(name);
  if (!definition) return Denied(`Unknown tool: ${name}`);
  if (ctx.signal?.aborted) return Denied('Interrupted by user.');
  if (gate) {
    const decision = await authorize(definition, args, gate);
    if (decision.kind === 'no') {
      return Denied(
        decision.correction
          ? `User declined ${name}: ${decision.correction}`
          : `User declined ${name}.`,
      );
    }
    if (decision.kind === 'session') gate.sessionApproved?.add(`${name}:${JSON.stringify(args)}`);
  }
  try {
    return await definition.execute(args, ctx);
  } catch (error) {
    return Denied(`${name} failed: ${(error as Error).message}`);
  }
}

/** Convert the registry into a Vercel AI SDK tool set. */
export function buildToolSet(options: ApprovalGateOptions): ToolSet {
  const toolSet: ToolSet = {};
  for (const definition of TOOL_DEFINITIONS) {
    toolSet[definition.name] = tool({
      description: definition.description,
      inputSchema: definition.schema,
      execute: async (args) =>
        executeToolCall(definition.name, args as Record<string, unknown>, options.ctx, options),
    });
  }
  return toolSet;
}
