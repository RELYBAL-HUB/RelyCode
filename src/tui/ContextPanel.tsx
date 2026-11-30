import React from 'react';
import { Box, Text } from 'ink';
import { findModel, PROVIDERS } from '../config/models.js';
import type { RelyCodeConfig } from '../config/store.js';
import { formatTokens } from '../ai/cost.js';

export interface ContextPanelProps {
  config: RelyCodeConfig;
  tokens: number;
  title: string;
}

export function ContextPanel({ config, tokens, title }: ContextPanelProps) {
  const model = findModel(config.provider, config.model);
  const windowSize = model?.contextWindow ?? 200_000;
  const percent = Math.min(100, Math.round((tokens / windowSize) * 100));
  return (
    <Box flexDirection="column" width={28} paddingX={1} borderStyle="single" borderColor="gray">
      <Text bold>{title}</Text>
      <Text dimColor>Context</Text>
      <Text>{formatTokens(tokens)} tokens</Text>
      <Text color={percent > 80 ? 'yellow' : undefined}>{percent}% used</Text>
      <Text dimColor> </Text>
      <Text dimColor>{PROVIDERS[config.provider]?.label ?? config.provider}</Text>
      <Text dimColor>{config.model}</Text>
    </Box>
  );
}
