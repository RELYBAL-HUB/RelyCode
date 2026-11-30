import React from 'react';
import { Box, Text } from 'ink';
import type { PermissionMode } from '../config/store.js';

export interface Suggestion {
  label: string;
  detail?: string;
}

export interface PromptInputProps {
  value: string;
  mode: PermissionMode;
  busy?: boolean;
  suggestions?: Suggestion[];
  suggestionIndex?: number;
  correction?: boolean;
  modelBadge?: string;
}

export const MODE_LABEL: Record<PermissionMode, string> = {
  plan: '⏸ plan mode',
  ask: '⏵ ask edits',
  auto: '⏵⏵ auto-accept edits',
};

export function PromptInput({
  value,
  mode,
  busy = false,
  suggestions = [],
  suggestionIndex = 0,
  correction = false,
  modelBadge,
}: PromptInputProps) {
  const lines = value.split('\n');
  return (
    <Box flexDirection="column">
      {suggestions.length > 0 && (
        <Box flexDirection="column" borderStyle="single" borderColor="gray" paddingX={1}>
          {suggestions.slice(0, 8).map((suggestion, index) => (
            <Text key={`${suggestion.label}-${index}`} color={index === suggestionIndex ? 'cyan' : undefined}>
              {index === suggestionIndex ? '❯ ' : '  '}
              {suggestion.label}
              {suggestion.detail ? `  ${suggestion.detail}` : ''}
            </Text>
          ))}
        </Box>
      )}
      <Box borderStyle="round" borderColor={busy ? 'gray' : 'cyan'} paddingX={1} flexDirection="row">
        <Text color="cyan">{correction ? '! ' : '> '}</Text>
        <Box flexDirection="column" flexGrow={1}>
          {lines.length ? (
            lines.map((line, index) => <Text key={index}>{line || ' '}</Text>)
          ) : (
            <Text dimColor>{busy ? 'Working… (Esc to interrupt)' : 'Type a message or / for commands'}</Text>
          )}
          {modelBadge ? <Text dimColor>[{modelBadge}]</Text> : null}
        </Box>
      </Box>
      <Text>
        <Text color={mode === 'plan' ? 'yellow' : mode === 'auto' ? 'green' : 'cyan'}>
          {MODE_LABEL[mode]}
        </Text>
        <Text dimColor>  · Shift+Tab to switch · Enter to send · Esc to interrupt</Text>
      </Text>
    </Box>
  );
}
