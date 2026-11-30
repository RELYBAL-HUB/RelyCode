import { spawn } from 'node:child_process';
import { resolveWithinCwd } from './path.js';
import type { ToolResult } from './types.js';

export interface BashOptions {
  command: string;
  cwd: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxOutputChars?: number;
}

export interface BashResult extends ToolResult {
  exitCode: number;
  durationMs: number;
}

const DANGEROUS_PATTERNS: Array<[RegExp, string]> = [
  [/(?:^|\s)rm\s+(-[a-zA-Z]*[rfF]|-[a-zA-Z]*f[a-zA-Z]*r)\s+(\/|~|\*|"\*")\b/i, 'recursive delete of a root/home path'],
  [/(?:^|\s)rm\s+-rf\s+(\/|~)\s*$/i, 'recursive delete of a root/home path'],
  [/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;/, 'fork bomb'],
  [/\bmkfs\b/i, 'filesystem formatting'],
  [/\bshutdown\b|\bhalt\b\s+-p|\breboot\b/i, 'system power control'],
  [/\bgit\s+push\s+.*--force(?:-with-lease)?\b/i, 'forced git push'],
  [/\bgit\s+reset\s+--hard\b/i, 'destructive git reset'],
  [/\bgit\s+clean\s+-[a-zA-Z]*f[a-zA-Z]*d/i, 'destructive git clean'],
  [/(?:del|erase|rd)\s+\/[sSqQ]\s+[cC]:\\/i, 'recursive Windows delete'],
  [/format\s+[cC]:/i, 'Windows disk format'],
];

/** Returns a reason when a command must never run automatically. */
export function dangerousCommandReason(command: string): string | null {
  for (const [pattern, reason] of DANGEROUS_PATTERNS) {
    if (pattern.test(command)) return reason;
  }
  return null;
}

function killProcessTree(child: ReturnType<typeof spawn>, signal: NodeJS.Signals): void {
  const pid = child.pid;
  if (!pid) return;
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    killer.on('error', () => undefined);
    return;
  }
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      // Already exited.
    }
  }
}

/** Sandboxed shell runner: workspace cwd, timeout and AbortSignal support. */
export function runBash(options: BashOptions): Promise<BashResult> {
  const started = Date.now();
  const result = (
    output: string,
    exitCode: number,
    isError = false,
  ): BashResult => ({
    output,
    exitCode,
    isError: isError || exitCode !== 0,
    durationMs: Date.now() - started,
  });

  const reason = dangerousCommandReason(options.command);
  if (reason) {
    return Promise.resolve(result(`Blocked dangerous command (${reason}): ${options.command}`, 1, true));
  }

  let cwd: string;
  try {
    cwd = resolveWithinCwd(options.cwd, '.');
  } catch {
    return Promise.resolve(result('Invalid working directory.', 1, true));
  }

  return new Promise<BashResult>((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(options.command, {
        cwd,
        shell: true,
        detached: process.platform !== 'win32',
        windowsHide: true,
        env: { ...process.env },
      });
    } catch (error) {
      resolve(result(`Failed to start command: ${(error as Error).message}`, 1, true));
      return;
    }

    const maxOutput = options.maxOutputChars ?? 40_000;
    let stdout = '';
    let stderr = '';
    let settled = false;
    let termination: { code: number; message: string } | null = null;

    const finish = (output: string, exitCode: number, isError = false) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
      resolve(result(output, exitCode, isError));
    };

    // Wait for the child (and its process tree) to close before resolving:
    // on Windows a still-running child keeps the workspace directory locked.
    const terminate = (reason: { code: number; message: string }) => {
      if (termination || settled) return;
      termination = reason;
      killProcessTree(child, 'SIGTERM');
      const fallback = setTimeout(() => finish(reason.message, reason.code, true), 3_000);
      fallback.unref?.();
    };

    const onAbort = () => terminate({ code: 130, message: 'Command interrupted by user (Esc).' });

    const timer = setTimeout(
      () => terminate({ code: 124, message: `Command timed out after ${options.timeoutMs ?? 120_000}ms.` }),
      options.timeoutMs ?? 120_000,
    );

    if (options.signal?.aborted) {
      onAbort();
      return;
    }
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const append = (chunk: Buffer, stream: 'stdout' | 'stderr') => {
      const text = chunk.toString('utf8');
      if (stream === 'stdout') {
        if (stdout.length < maxOutput) stdout += text.slice(0, maxOutput - stdout.length);
      } else if (stderr.length < maxOutput) {
        stderr += text.slice(0, maxOutput - stderr.length);
      }
    };

    child.stdout?.on('data', (chunk: Buffer) => append(chunk, 'stdout'));
    child.stderr?.on('data', (chunk: Buffer) => append(chunk, 'stderr'));
    child.on('error', (error) => finish(`Command error: ${error.message}`, 1, true));
    child.on('close', (code) => {
      if (termination) {
        finish(termination.message, termination.code, true);
        return;
      }
      const combined = [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean).join('\n');
      const output = combined || `(exit ${code ?? 0}, no output)`;
      finish(output, code ?? 0);
    });
  });
}

export function bashLabel(command: string): string {
  const oneLine = command.replace(/\s+/g, ' ').trim();
  return oneLine.length > 80 ? `${oneLine.slice(0, 77)}…` : oneLine;
}
