import React from 'react';
import { Text } from 'ink';
import { findModel } from '../config/models.js';
import type { RelyCodeConfig } from '../config/store.js';
import { formatTokens } from '../ai/cost.js';

export interface StatusBarProps {
  config: RelyCodeConfig;
  tokens: number;
  shellCount: number;
  cwd: string;
}

export function StatusBar({ config, tokens, shellCount, cwd }: StatusBarProps) {
  const model = findModel(config.provider, config.model);
  const percent = Math.min(100, Math.round((tokens / (model?.contextWindow ?? 200_000)) * 100));
  return (
    <Text dimColor>
      esc interrupt  ·  ↓ {shellCount} shell  ·  {formatTokens(tokens)} ({percent}%)  ·  ctrl+p commands  ·  Zero-Telemetry  ·  {cwd}
    </Text>
  );
}
