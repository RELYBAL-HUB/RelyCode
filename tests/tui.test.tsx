import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React from 'react';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { render } from 'ink-testing-library';
import { MockLanguageModelV2 } from 'ai/test';
import { App } from '../src/tui/App.js';
import { defaultConfig } from '../src/config/store.js';

let root: string;
let configPath: string;

const flush = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'relycode-tui-'));
  configPath = path.join(root, 'config.json');
});

afterEach(async () => {
  // Windows can keep a short handle on a just-written config file.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await rm(root, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
});

function readyConfig() {
  return {
    ...defaultConfig(),
    onboardingComplete: true,
    trustedFolders: [],
  };
}

describe('RelyCode TUI', () => {
  it('renders the Claude Code style welcome banner and status bar', async () => {
    const view = render(
      <App cwd={root} config={readyConfig()} configPath={configPath} skipTrust skipOnboarding skipSessionInfo />,
    );
    await flush();
    const frame = view.lastFrame() ?? '';
    expect(frame).toContain('Welcome to RelyCode');
    expect(frame).toContain('Powered by RELYBAL');
    expect(frame).toContain('Mode: Ask Edits');
    expect(frame).toContain('Zero-Telemetry');
    view.unmount();
  });

  it('cycles Shift+Tab through plan, ask and auto modes', async () => {
    const view = render(
      <App cwd={root} config={readyConfig()} configPath={configPath} skipTrust skipOnboarding skipSessionInfo />,
    );
    await flush();
    expect(view.lastFrame()).toContain('ask edits');
    view.stdin.write('\u001b[Z');
    await flush();
    expect(view.lastFrame()).toContain('auto-accept edits');
    view.stdin.write('\u001b[Z');
    await flush();
    expect(view.lastFrame()).toContain('plan mode');
    view.unmount();
  });

  it('opens the slash command palette and runs /help', async () => {
    const view = render(
      <App cwd={root} config={readyConfig()} configPath={configPath} skipTrust skipOnboarding skipSessionInfo />,
    );
    await flush();
    view.stdin.write('/');
    await flush();
    expect(view.lastFrame()).toContain('/model');
    expect(view.lastFrame()).toContain('/doctor');
    view.stdin.write('help');
    await flush();
    view.stdin.write('\r');
    await flush(200);
    expect(view.lastFrame()).toContain('RelyCode commands:');
    view.unmount();
  });

  it('fuzzy-autocompletes @file paths', async () => {
    const view = render(
      <App
        cwd={root}
        config={readyConfig()}
        configPath={configPath}
        skipTrust
        skipOnboarding
        skipSessionInfo
        files={['alpha.ts', 'beta.ts']}
      />,
    );
    await flush();
    view.stdin.write('@alp');
    await flush();
    expect(view.lastFrame()).toContain('@alpha.ts');
    view.unmount();
  });

  it('asks for folder trust on first run in a new folder', async () => {
    const view = render(
      <App cwd={root} config={defaultConfig()} configPath={configPath} skipOnboarding />,
    );
    await flush();
    expect(view.lastFrame()).toContain('Do you trust the files in this folder?');
    view.stdin.write('\r');
    await flush(150);
    expect(view.lastFrame()).not.toContain('Do you trust the files in this folder?');
    expect(view.lastFrame()).toContain('Welcome to RelyCode');
    view.unmount();
  });

  it('aborts an active stream when Esc is pressed', async () => {
    let captured: AbortSignal | undefined;
    const model = new MockLanguageModelV2({
      doStream: async ({ abortSignal }) => {
        captured = abortSignal;
        return {
          stream: new ReadableStream({
            start(controller) {
              if (abortSignal) {
                abortSignal.addEventListener('abort', () => {
                  controller.enqueue({
                    type: 'finish',
                    finishReason: 'abort',
                    usage: { inputTokens: 1, outputTokens: 0, totalTokens: 1 },
                  });
                  controller.close();
                });
              }
            },
          }),
        } as never;
      },
    });
    const view = render(
      <App
        cwd={root}
        config={readyConfig()}
        configPath={configPath}
        skipTrust
        skipOnboarding
        modelFactory={() => model as never}
      />,
    );
    await flush();
    view.stdin.write('hello');
    view.stdin.write('\r');
    await flush(150);
    expect(captured).toBeDefined();
    view.stdin.write('\u001b');
    await flush(150);
    expect(captured?.aborted).toBe(true);
    view.unmount();
  });
});
