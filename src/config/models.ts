/**
 * Built-in provider and model presets.
 *
 * RelyCode is model-agnostic: every provider is reachable with a user-supplied
 * key (BYOK) and Ollama works with no key and no network access at all.
 * Pricing values are conservative public-list-price estimates in USD per
 * million tokens and are used ONLY for the local `/cost` display. No prices
 * or usage data ever leave the machine.
 */

export type ProviderId =
  | 'anthropic'
  | 'openai'
  | 'google'
  | 'openrouter'
  | 'deepseek'
  | 'groq'
  | 'ollama';

export interface ModelPreset {
  /** Provider-specific model id passed to the API. */
  id: string;
  /** Human friendly label shown in the selector and status bar. */
  label: string;
  contextWindow: number;
  inputPricePerMillion: number;
  outputPricePerMillion: number;
  description?: string;
}

export interface ProviderPreset {
  id: ProviderId;
  label: string;
  apiKeyEnv: string | null;
  requiresApiKey: boolean;
  defaultBaseURL?: string;
  docsURL: string;
  keyHelpURL?: string;
  models: ModelPreset[];
}

export const PROVIDERS: Record<ProviderId, ProviderPreset> = {
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    apiKeyEnv: 'ANTHROPIC_API_KEY',
    requiresApiKey: true,
    docsURL: 'https://docs.anthropic.com/en/api/overview',
    keyHelpURL: 'https://console.anthropic.com/settings/keys',
    models: [
      {
        id: 'claude-sonnet-4-5-20250929',
        label: 'Claude Sonnet 4.5',
        contextWindow: 200_000,
        inputPricePerMillion: 3,
        outputPricePerMillion: 15,
        description: 'Balanced speed and capability (recommended)',
      },
      {
        id: 'claude-opus-4-1-20250805',
        label: 'Claude Opus 4.1',
        contextWindow: 200_000,
        inputPricePerMillion: 15,
        outputPricePerMillion: 75,
        description: 'Most capable for hard refactors',
      },
      {
        id: 'claude-haiku-4-5-20251001',
        label: 'Claude Haiku 4.5',
        contextWindow: 200_000,
        inputPricePerMillion: 1,
        outputPricePerMillion: 5,
        description: 'Fast and inexpensive',
      },
    ],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    apiKeyEnv: 'OPENAI_API_KEY',
    requiresApiKey: true,
    defaultBaseURL: 'https://api.openai.com/v1',
    docsURL: 'https://platform.openai.com/docs/api-reference',
    keyHelpURL: 'https://platform.openai.com/api-keys',
    models: [
      {
        id: 'gpt-5',
        label: 'GPT-5',
        contextWindow: 128_000,
        inputPricePerMillion: 1.25,
        outputPricePerMillion: 10,
        description: 'Flagship reasoning model',
      },
      {
        id: 'gpt-4.1',
        label: 'GPT-4.1',
        contextWindow: 1_000_000,
        inputPricePerMillion: 2,
        outputPricePerMillion: 8,
        description: 'Large context workhorse',
      },
      {
        id: 'gpt-4o-mini',
        label: 'GPT-4o mini',
        contextWindow: 128_000,
        inputPricePerMillion: 0.15,
        outputPricePerMillion: 0.6,
        description: 'Cheap and fast',
      },
    ],
  },
  google: {
    id: 'google',
    label: 'Google Gemini',
    apiKeyEnv: 'GOOGLE_GENERATIVE_AI_API_KEY',
    requiresApiKey: true,
    docsURL: 'https://ai.google.dev/gemini-api/docs',
    keyHelpURL: 'https://aistudio.google.com/app/apikey',
    models: [
      {
        id: 'gemini-2.5-pro',
        label: 'Gemini 2.5 Pro',
        contextWindow: 1_000_000,
        inputPricePerMillion: 1.25,
        outputPricePerMillion: 10,
        description: 'Deep reasoning, huge context',
      },
      {
        id: 'gemini-2.5-flash',
        label: 'Gemini 2.5 Flash',
        contextWindow: 1_000_000,
        inputPricePerMillion: 0.3,
        outputPricePerMillion: 2.5,
        description: 'Fast and affordable (recommended)',
      },
      {
        id: 'gemini-2.0-flash',
        label: 'Gemini 2.0 Flash',
        contextWindow: 1_000_000,
        inputPricePerMillion: 0.1,
        outputPricePerMillion: 0.4,
        description: 'Very low cost',
      },
    ],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    requiresApiKey: true,
    defaultBaseURL: 'https://openrouter.ai/api/v1',
    docsURL: 'https://openrouter.ai/docs',
    keyHelpURL: 'https://openrouter.ai/keys',
    models: [
      {
        id: 'anthropic/claude-sonnet-4.5',
        label: 'Claude Sonnet 4.5 (via OpenRouter)',
        contextWindow: 200_000,
        inputPricePerMillion: 3,
        outputPricePerMillion: 15,
      },
      {
        id: 'openai/gpt-5',
        label: 'GPT-5 (via OpenRouter)',
        contextWindow: 128_000,
        inputPricePerMillion: 1.25,
        outputPricePerMillion: 10,
      },
      {
        id: 'google/gemini-2.5-flash',
        label: 'Gemini 2.5 Flash (via OpenRouter)',
        contextWindow: 1_000_000,
        inputPricePerMillion: 0.3,
        outputPricePerMillion: 2.5,
      },
      {
        id: 'meta-llama/llama-3.3-70b-instruct',
        label: 'Llama 3.3 70B (via OpenRouter)',
        contextWindow: 131_072,
        inputPricePerMillion: 0.59,
        outputPricePerMillion: 0.79,
      },
    ],
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    requiresApiKey: true,
    defaultBaseURL: 'https://api.deepseek.com/v1',
    docsURL: 'https://api-docs.deepseek.com/',
    keyHelpURL: 'https://platform.deepseek.com/api_keys',
    models: [
      {
        id: 'deepseek-chat',
        label: 'DeepSeek V3 Chat',
        contextWindow: 64_000,
        inputPricePerMillion: 0.27,
        outputPricePerMillion: 1.1,
        description: 'Very low cost',
      },
      {
        id: 'deepseek-reasoner',
        label: 'DeepSeek R1',
        contextWindow: 64_000,
        inputPricePerMillion: 0.55,
        outputPricePerMillion: 2.19,
        description: 'Reasoning model',
      },
    ],
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    apiKeyEnv: 'GROQ_API_KEY',
    requiresApiKey: true,
    defaultBaseURL: 'https://api.groq.com/openai/v1',
    docsURL: 'https://console.groq.com/docs/quickstart',
    keyHelpURL: 'https://console.groq.com/keys',
    models: [
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B (Groq)',
        contextWindow: 131_072,
        inputPricePerMillion: 0.59,
        outputPricePerMillion: 0.79,
      },
      {
        id: 'openai/gpt-oss-120b',
        label: 'GPT-OSS 120B (Groq)',
        contextWindow: 131_072,
        inputPricePerMillion: 0.15,
        outputPricePerMillion: 0.6,
      },
    ],
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (local / free)',
    apiKeyEnv: null,
    requiresApiKey: false,
    defaultBaseURL: 'http://localhost:11434/v1',
    docsURL: 'https://ollama.com/download',
    models: [
      {
        id: 'qwen2.5-coder:7b',
        label: 'Qwen2.5 Coder 7B',
        contextWindow: 32_000,
        inputPricePerMillion: 0,
        outputPricePerMillion: 0,
        description: 'Great local coding model (recommended)',
      },
      {
        id: 'llama3.2',
        label: 'Llama 3.2',
        contextWindow: 128_000,
        inputPricePerMillion: 0,
        outputPricePerMillion: 0,
      },
      {
        id: 'codellama',
        label: 'CodeLlama',
        contextWindow: 16_000,
        inputPricePerMillion: 0,
        outputPricePerMillion: 0,
      },
      {
        id: 'deepseek-coder-v2',
        label: 'DeepSeek Coder V2',
        contextWindow: 128_000,
        inputPricePerMillion: 0,
        outputPricePerMillion: 0,
      },
    ],
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

export const DEFAULT_PROVIDER: ProviderId = 'ollama';
export const DEFAULT_MODEL_ID = PROVIDERS.ollama.models[0]!.id;

/** Return the preset for a model id, searching the selected provider first. */
export function findModel(
  provider: ProviderId,
  modelId: string,
): ModelPreset | undefined {
  return (
    PROVIDERS[provider].models.find((model) => model.id === modelId) ??
    PROVIDER_IDS.flatMap((id) => PROVIDERS[id].models).find(
      (model) => model.id === modelId,
    )
  );
}

/** Fall back to a known model when the configured id is custom or stale. */
export function resolveModels(provider: ProviderId, modelId: string): ModelPreset {
  return findModel(provider, modelId) ?? PROVIDERS[provider].models[0]!;
}

export function getBaseURL(provider: ProviderId, override?: string): string | undefined {
  return override?.trim() || PROVIDERS[provider].defaultBaseURL;
}

export function getApiKey(provider: ProviderId, stored?: string): string | undefined {
  const fromEnv = PROVIDERS[provider].apiKeyEnv
    ? process.env[PROVIDERS[provider].apiKeyEnv!]
    : undefined;
  return stored?.trim() || fromEnv?.trim() || undefined;
}

export function providerLabel(modelLabel: string, provider: ProviderId): string {
  return `${PROVIDERS[provider].label}/${modelLabel}`;
}
