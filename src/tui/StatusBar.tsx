import React from 'react';
import { Text } from 'ink';
import { PROVIDERS } from '../config/models.js';
import type { PermissionMode, RelyCodeConfig } from '../config/store.js';
import { formatCost, formatTokens, type TokenUsage } from '../ai/cost.js';

export interface StatusBarProps {
  mode: PermissionMode;
  config: RelyCodeConfig;
  usage: TokenUsage;
  cost: number;
}

const MODE_STATUS: Record<PermissionMode, string> = {
  plan: 'Plan',
  ask: 'Ask Edits',
  auto: 'Auto-Accept Edits',
};

export function StatusBar({ mode, config, usage, cost }: StatusBarProps) {
  const tokens = usage.inputTokens + usage.outputTokens;
  const model = `${PROVIDERS[config.provider]?.label ?? config.provider}/${config.model}`;
  return (
    <Text dimColor>
      [Mode: {MODE_STATUS[mode]}] | Model: {model} | Tokens: {formatTokens(tokens)} | {formatCost(cost)} | RELYBAL Zero-Telemetry
    </Text>
  );
}
