import type { PermissionMode } from '../config/store.js';

export interface ToolContext {
  cwd: string;
  signal?: AbortSignal;
  /** Overridable for tests; defaults to ~/.relycode/snapshots. */
  snapshotsDir?: string;
}

export interface ToolResult {
  output: string;
  isError?: boolean;
  /** Unified diff for edit/write tools, rendered inline by the TUI. */
  diff?: string;
  changedPath?: string;
  data?: unknown;
}

export type ToolRisk = 'read' | 'write' | 'shell';

export interface ApprovalRequest {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  preview: string;
  risk: ToolRisk;
}

export interface ApprovalDecision {
  kind: 'yes' | 'session' | 'no';
  correction?: string;
}

export type ApprovalHandler = (request: ApprovalRequest) => Promise<ApprovalDecision>;

export interface ApprovalGateOptions {
  mode: PermissionMode;
  handler?: ApprovalHandler;
  ctx: ToolContext;
  /** Filled by `session` decisions so subsequent identical calls are auto-approved. */
  sessionApproved?: Set<string>;
}

export interface ToolDefinition<TArgs extends Record<string, unknown> = Record<string, unknown>> {
  name: string;
  description: string;
  risk: ToolRisk;
  /** Zod schema describing the arguments for the LLM. */
  schema: any;
  execute: (args: TArgs, ctx: ToolContext) => Promise<ToolResult>;
  /** Short human readable row shown in the transcript, e.g. Read(src/x.ts). */
  label: (args: TArgs) => string;
}
