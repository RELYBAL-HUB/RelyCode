import React from 'react';
import { Box, Text } from 'ink';
import type { ApprovalRequest } from '../tools/types.js';

export interface ApprovalPromptProps {
  request: ApprovalRequest;
  selected: number;
  correctionMode?: boolean;
  correction?: string;
}

export function ApprovalPrompt({
  request,
  selected,
  correctionMode = false,
  correction = '',
}: ApprovalPromptProps) {
  const options = [
    'Yes',
    "Yes, and don't ask again for this session",
    'No, and tell RelyCode what to do differently',
  ];
  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={1} marginY={1}>
      <Text bold color="yellow">
        Allow {request.tool}?
      </Text>
      <Text dimColor>{request.preview}</Text>
      <Box flexDirection="column" marginTop={1}>
        {options.map((option, index) => (
          <Text key={option} color={index === selected ? 'cyan' : undefined}>
            {index === selected ? '❯ ' : '  '}
            {index + 1}. {option}
          </Text>
        ))}
      </Box>
      {correctionMode && (
        <Box marginTop={1} flexDirection="column">
          <Text>What should RelyCode do instead?</Text>
          <Text color="cyan">! {correction || '_'}</Text>
        </Box>
      )}
      <Text dimColor>↑/↓ or 1/2/3 · Enter to confirm · Esc to decline</Text>
    </Box>
  );
}
