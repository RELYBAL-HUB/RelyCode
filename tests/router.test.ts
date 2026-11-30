import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MockLanguageModelV2 } from 'ai/test';
import { estimateCost, formatCost, formatTokens } from '../src/ai/cost.js';
import { runAgent, toModelMessages } from '../src/ai/router.js';
import { defaultConfig } from '../src/config/store.js';
import { buildToolSet } from '../src/tools/registry.js';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'relycode-router-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function textModel(chunks: string[], tokens = { inputTokens: 12, outputTokens: 5 }) {
  return new MockLanguageModelV2({
    doStream: {
      stream: new ReadableStream({
        start(controller) {
          const id = 'text-1';
          controller.enqueue({ type: 'text-start', id });
          for (const delta of chunks) controller.enqueue({ type: 'text-delta', id, delta });
          controller.enqueue({ type: 'text-end', id });
          controller.enqueue({ type: 'finish', finishReason: 'stop', usage: { ...tokens, totalTokens: tokens.inputTokens + tokens.outputTokens } });
          controller.close();
        },
      }),
    },
  });
}

describe('AI router', () => {
  it('streams text deltas and reports token usage', async () => {
    const deltas: string[] = [];
    const result = await runAgent({
      config: defaultConfig(),
      messages: [{ role: 'user', content: 'hello' }],
      system: 'You are RelyCode.',
      modelFactory: () => textModel(['Hel', 'lo']) as never,
      events: { onText: (delta) => deltas.push(delta) },
    });
    expect(deltas.join('')).toBe('Hello');
    expect(result.text).toContain('Hello');
    expect(result.usage.inputTokens).toBe(12);
    expect(result.usage.outputTokens).toBe(5);
  });

  it('executes a tool call and continues to a final answer', async () => {
    await writeFile(path.join(root, 'note.txt'), 'secret=42\n', 'utf8');
    const model = new MockLanguageModelV2({
      doStream: [
        {
          stream: new ReadableStream({
            start(controller) {
              controller.enqueue({ type: 'tool-input-start', id: 'call-1', toolName: 'Read' });
              controller.enqueue({ type: 'tool-input-end', id: 'call-1' });
              controller.enqueue({ type: 'tool-call', toolCallId: 'call-1', toolName: 'Read', input: JSON.stringify({ path: 'note.txt' }) });
              controller.enqueue({
                type: 'finish',
                finishReason: 'tool-calls',
                usage: { inputTokens: 20, outputTokens: 4, totalTokens: 24 },
              });
              controller.close();
            },
          }),
        },
        {
          stream: new ReadableStream({
            start(controller) {
              controller.enqueue({ type: 'text-start', id: 'text-2' });
              controller.enqueue({ type: 'text-delta', id: 'text-2', delta: 'Found it.' });
              controller.enqueue({ type: 'text-end', id: 'text-2' });
              controller.enqueue({
                type: 'finish',
                finishReason: 'stop',
                usage: { inputTokens: 30, outputTokens: 3, totalTokens: 33 },
              });
              controller.close();
            },
          }),
        },
      ],
    });
    const results: string[] = [];
    const result = await runAgent({
      config: defaultConfig(),
      messages: [{ role: 'user', content: 'read note.txt' }],
      system: 'You are RelyCode.',
      modelFactory: () => model as never,
      tools: buildToolSet({ mode: 'auto', ctx: { cwd: root }, sessionApproved: new Set() }),
      events: { onToolResult: (_name, output) => results.push(output) },
    });
    expect(result.toolCalls.some((call) => call.name === 'Read')).toBe(true);
    expect(result.text).toContain('Found it.');
    expect(results.join('\n')).toContain('secret=42');
  });

  it('converts tool messages into SDK messages', () => {
    const messages = toModelMessages([
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'ok' },
      { role: 'tool', content: 'done', toolCallId: 'call-1', toolName: 'Read' },
    ]);
    expect(messages).toHaveLength(3);
    expect(messages[2]?.role).toBe('tool');
  });
});

describe('local cost estimate', () => {
  it('computes zero cost for Ollama and formats values', () => {
    const config = defaultConfig();
    expect(estimateCost(config.provider, config.model, { inputTokens: 1000, outputTokens: 1000 })).toBe(0);
    expect(formatTokens(1800)).toBe('1.8k');
    expect(formatCost(0.0042)).toBe('$0.0042');
  });
});
