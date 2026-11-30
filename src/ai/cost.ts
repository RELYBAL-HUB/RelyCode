import { findModel, type ProviderId } from '../config/models.js';

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export const ZERO_USAGE: TokenUsage = { inputTokens: 0, outputTokens: 0 };

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    inputTokens: a.inputTokens + (b.inputTokens || 0),
    outputTokens: a.outputTokens + (b.outputTokens || 0),
  };
}

/** Local-only estimate using bundled list prices; never contacts a pricing API. */
export function estimateCost(provider: ProviderId, modelId: string, usage: TokenUsage): number {
  const model = findModel(provider, modelId);
  if (!model) return 0;
  return (
    (usage.inputTokens / 1_000_000) * model.inputPricePerMillion +
    (usage.outputTokens / 1_000_000) * model.outputPricePerMillion
  );
}

export function formatTokens(tokens: number): string {
  if (tokens < 1_000) return String(tokens);
  if (tokens < 1_000_000) return `${(tokens / 1_000).toFixed(tokens < 10_000 ? 1 : 0)}k`;
  return `${(tokens / 1_000_000).toFixed(1)}M`;
}

export function formatCost(cost: number): string {
  if (cost === 0) return '$0.00';
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(3)}`;
}
