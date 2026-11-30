import React from 'react';
import { Box, Text } from 'ink';

export interface TrustPromptProps {
  cwd: string;
  selected: number;
}

export function TrustPrompt({ cwd, selected }: TrustPromptProps) {
  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={1} marginBottom={1}>
      <Text bold color="yellow">First run in this folder</Text>
      <Text>Do you trust the files in this folder?</Text>
      <Text dimColor>{cwd}</Text>
      <Text dimColor>RelyCode can read these files and, with your approval, edit them.</Text>
      <Box marginTop={1} flexDirection="column">
        <Text color={selected === 0 ? 'green' : undefined}>
          {selected === 0 ? '❯ ' : '  '}1. Yes, proceed
        </Text>
        <Text color={selected === 1 ? 'green' : undefined}>
          {selected === 1 ? '❯ ' : '  '}2. No, exit
        </Text>
      </Box>
      <Text dimColor>↑/↓ to choose · Enter to confirm</Text>
    </Box>
  );
}
