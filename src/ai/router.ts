/**
 * Unified streaming + tool-calling router built on the Vercel AI SDK.
 *
 * One interface covers Anthropic, OpenAI, Gemini, OpenRouter, DeepSeek, Groq
 * and local Ollama. API keys are read from the local config or environment
 * variables; there is no relay server and no telemetry.
 */

import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import {
  stepCountIs,
  streamText,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
} from 'ai';
import {
  getApiKey,
  getBaseURL,
  PROVIDERS,
  type ProviderId,
} from '../config/models.js';
import type { RelyCodeConfig } from '../config/store.js';
import { ZERO_USAGE, type TokenUsage } from './cost.js';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  /** Required for tool messages so the SDK can pair them with the call. */
  toolCallId?: string;
  toolName?: string;
}

export interface RouterEvents {
  onText?: (delta: string) => void;
  onToolCall?: (name: string, args: Record<string, unknown>, id: string) => void;
  onToolResult?: (name: string, output: string, id: string) => void;
  onStep?: (step: number) => void;
}

export interface RunAgentOptions {
  config: RelyCodeConfig;
  messages: ChatMessage[];
  system: string;
  signal?: AbortSignal;
  tools?: ToolSet;
  events?: RouterEvents;
  /** Injectable for offline tests. */
  modelFactory?: (config: RelyCodeConfig) => LanguageModel;
  maxSteps?: number;
}

export interface AgentResult {
  text: string;
  usage: TokenUsage;
  toolCalls: Array<{ name: string; args: Record<string, unknown> }>;
  finishReason: string;
}

/** Build a Vercel AI SDK language model for the selected provider. */
export function resolveLanguageModel(config: RelyCodeConfig): LanguageModel {
  const provider: ProviderId = config.provider;
  const apiKey = getApiKey(provider, config.apiKeys[provider]);
  const baseURL = getBaseURL(provider, config.baseUrls[provider]);
  const modelId = config.model;

  switch (provider) {
    case 'anthropic':
      if (!apiKey) throw new Error('Anthropic requires an API key. Run /model to add one.');
      return createAnthropic({ apiKey })(modelId);
    case 'openai':
      if (!apiKey) throw new Error('OpenAI requires an API key. Run /model to add one.');
      return createOpenAI({ apiKey, baseURL })(modelId);
    case 'google':
      if (!apiKey) throw new Error('Google Gemini requires an API key. Run /model to add one.');
      return createGoogleGenerativeAI({ apiKey })(modelId);
    case 'openrouter':
    case 'deepseek':
    case 'groq':
      if (!apiKey) {
        throw new Error(`${PROVIDERS[provider].label} requires an API key. Run /model to add one.`);
      }
      return createOpenAICompatible({ name: provider, baseURL: baseURL!, apiKey })(modelId);
    case 'ollama':
      return createOpenAICompatible({
        name: 'ollama',
        baseURL: baseURL ?? 'http://localhost:11434/v1',
        apiKey: apiKey ?? 'ollama',
      })(modelId);
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}

/** Translate the TUI's simple message list into AI SDK model messages. */
export function toModelMessages(messages: ChatMessage[]): ModelMessage[] {
  const result: ModelMessage[] = [];
  for (const message of messages) {
    if (message.role === 'tool') {
      result.push({
        role: 'tool',
        content: [
          {
            type: 'tool-result',
            toolCallId: message.toolCallId ?? '',
            toolName: message.toolName ?? 'unknown',
            output: { type: 'text', value: message.content },
          },
        ],
      } as ModelMessage);
    } else {
      result.push({
        role: message.role,
        content: [{ type: 'text', text: message.content }],
      } as ModelMessage);
    }
  }
  return result;
}

/** AI SDK v5 may deliver tool output as text, JSON or a content array. */
export function toolOutputToText(output: unknown): string {
  if (typeof output === 'string') return output;
  if (output == null) return '';
  if (Array.isArray(output)) {
    return output
      .map((part) =>
        typeof part === 'string'
          ? part
          : ((part as { text?: string; value?: string }).text ??
            (part as { value?: string }).value ??
            JSON.stringify(part)),
      )
      .join('\n');
  }
  if (typeof output === 'object') {
    const value = output as { value?: unknown; text?: unknown };
    if (typeof value.value === 'string') return value.value;
    if (typeof value.text === 'string') return value.text;
    return JSON.stringify(output);
  }
  return String(output);
}

/**
 * Run one agent turn. Tool execution happens inside the SDK (maxSteps loop),
 * so approvals are resolved by the tool gatekeeper injected through `tools`.
 */
export async function runAgent(options: RunAgentOptions): Promise<AgentResult> {
  const model = options.modelFactory
    ? options.modelFactory(options.config)
    : resolveLanguageModel(options.config);
  const events = options.events ?? {};
  const toolCalls: AgentResult['toolCalls'] = [];
  let usage = ZERO_USAGE;
  let finishUsage: TokenUsage | null = null;
  let finishReason = 'unknown';

  const params: Record<string, unknown> = {
    model,
    system: options.system,
    messages: toModelMessages(options.messages),
    tools: options.tools ?? {},
    abortSignal: options.signal,
    maxOutputTokens: options.config.maxTokens,
    temperature: 0.2,
    stopWhen: stepCountIs(options.maxSteps ?? 8),
    // Accepted by AI SDK v4 for compatibility with older installations.
    maxSteps: options.maxSteps ?? 8,
  };

  // The SDK stream is intentionally consumed manually so the TUI can render
  // text and tool rows the moment they arrive.
  const stream = streamText(params as Parameters<typeof streamText>[0]);

  for await (const part of stream.fullStream) {
    switch (part.type) {
      case 'text-delta':
        events.onText?.(part.text ?? '');
        break;
      case 'tool-call': {
        const args = (part.input ?? {}) as Record<string, unknown>;
        toolCalls.push({ name: part.toolName, args });
        events.onToolCall?.(part.toolName, args, part.toolCallId);
        break;
      }
      case 'tool-result':
        events.onToolResult?.(part.toolName, toolOutputToText(part.output), part.toolCallId);
        break;
      case 'start':
      case 'start-step':
        events.onStep?.((part as { step?: number }).step ?? 1);
        break;
      case 'finish': {
        const raw = (part as { totalUsage?: Record<string, number> }).totalUsage;
        if (raw) {
          finishUsage = {
            inputTokens: raw.inputTokens ?? raw.promptTokens ?? 0,
            outputTokens: raw.outputTokens ?? raw.completionTokens ?? 0,
          };
        }
        finishReason = String((part as { finishReason?: string }).finishReason ?? 'stop');
        break;
      }
      case 'error': {
        const error = (part as { error?: unknown }).error;
        throw error instanceof Error ? error : new Error(String(error));
      }
      default:
        break;
    }
  }

  let text = '';
  try {
    text = await stream.text;
  } catch {
    // An aborted stream still keeps the text already emitted via onText.
  }
  try {
    const finalUsage = await stream.usage;
    if (finalUsage) {
      usage = {
        inputTokens:
          (finalUsage as { inputTokens?: number; promptTokens?: number }).inputTokens ??
          (finalUsage as { promptTokens?: number }).promptTokens ??
          0,
        outputTokens:
          (finalUsage as { outputTokens?: number; completionTokens?: number }).outputTokens ??
          (finalUsage as { completionTokens?: number }).completionTokens ??
          0,
      };
    }
  } catch {
    // Usage is informational only.
  }
  usage = finishUsage ?? usage;
  return { text, usage, toolCalls, finishReason };
}
