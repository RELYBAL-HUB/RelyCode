#!/usr/bin/env node
/** RelyCode CLI entry point. No sign-in, no telemetry, no background processes. */

import { Command } from 'commander';
import { render } from 'ink';
import React from 'react';
import { runDoctor, formatDoctorReport } from './ai/doctor.js';
import { runAgent } from './ai/router.js';
import { buildSystemPrompt } from './ai/systemPrompt.js';
import {
  getConfigPath,
  loadConfig,
  type PermissionMode,
  type RelyCodeConfig,
} from './config/store.js';
import { PROVIDERS, PROVIDER_IDS, type ProviderId } from './config/models.js';
import { buildToolSet } from './tools/registry.js';
import { App } from './tui/App.js';
import { VERSION } from './version.js';

const program = new Command();

program
  .name('relycode')
  .description('Open-source AI coding agent powered by RELYBAL. No sign-in · Zero telemetry.')
  .version(VERSION, '-v, --version', 'print the RelyCode version')
  .option('-p, --print <prompt>', 'run a single prompt without the TUI and exit')
  .option('-m, --model <model>', 'model id to use for this run')
  .option('--provider <provider>', `provider (${PROVIDER_IDS.join(', ')})`)
  .option('-y, --yes', 'auto-accept file edits in print mode (shell commands still need care)')
  .option('--cwd <directory>', 'workspace directory (defaults to the current directory)')
  .option('--skip-onboarding', 'skip the first-run setup wizard')
  .option('--doctor', 'run diagnostics and exit');

async function applyOverrides(config: RelyCodeConfig, options: Record<string, unknown>): Promise<RelyCodeConfig> {
  let next = { ...config };
  if (typeof options.provider === 'string') {
    const provider = options.provider as ProviderId;
    if (!PROVIDER_IDS.includes(provider)) {
      throw new Error(`Unknown provider "${provider}". Choose from: ${PROVIDER_IDS.join(', ')}`);
    }
    next = {
      ...next,
      provider,
      model: typeof options.model === 'string' ? options.model : PROVIDERS[provider].models[0]!.id,
    };
  }
  if (typeof options.model === 'string') next = { ...next, model: options.model };
  return next;
}

async function main(): Promise<void> {
  await program.parseAsync(process.argv);
  const options = program.opts<Record<string, unknown>>();
  const cwd = typeof options.cwd === 'string' ? options.cwd : process.cwd();
  let config = await loadConfig();

  try {
    config = await applyOverrides(config, options);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    process.exitCode = 1;
    return;
  }

  if (options.doctor) {
    const checks = await runDoctor(config, cwd);
    process.stdout.write(`${formatDoctorReport(checks)}\n`);
    return;
  }

  if (typeof options.print === 'string') {
    const mode: PermissionMode = options.yes ? 'auto' : 'plan';
    const tools = buildToolSet({
      mode,
      ctx: { cwd },
      sessionApproved: new Set<string>(),
    });
    const system = await buildSystemPrompt({ cwd, mode, config });
    try {
      const result = await runAgent({
        config,
        messages: [{ role: 'user', content: options.print }],
        system,
        tools,
        events: {
          onText: (delta) => process.stdout.write(delta),
          onToolCall: (name, args) => {
            const target = String(args.path ?? args.command ?? '');
            process.stderr.write(`[${name}] ${target}\n`);
          },
        },
      });
      if (result.text) process.stdout.write('\n');
    } catch (error) {
      process.stderr.write(`RelyCode error: ${(error as Error).message}\n`);
      process.exitCode = 1;
    }
    return;
  }

  if (!process.stdin.isTTY) {
    process.stderr.write(
      'RelyCode needs an interactive terminal. Use `relycode -p "your prompt"` for non-interactive use.\n',
    );
    process.exitCode = 1;
    return;
  }

  const instance = render(
    <App
      cwd={cwd}
      config={config}
      configPath={getConfigPath()}
      skipOnboarding={Boolean(options.skipOnboarding)}
      onExit={(code) => {
        process.exitCode = code;
      }}
    />,
  );
  await instance.waitUntilExit();
}

void main().catch((error) => {
  process.stderr.write(`Fatal: ${(error as Error).stack ?? String(error)}\n`);
  process.exitCode = 1;
});
