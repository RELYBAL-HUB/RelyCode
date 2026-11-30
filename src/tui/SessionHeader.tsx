import React from 'react';
import { Box, Text } from 'ink';

export interface SessionHeaderProps {
  title: string;
  branch?: string;
}

export function SessionHeader({ title, branch }: SessionHeaderProps) {
  return (
    <Box height={1} flexShrink={0}>
      <Text inverse> RC </Text>
      <Text dimColor> | </Text>
      <Text bold>{title}</Text>
      {branch ? (
        <>
          <Text dimColor> </Text>
          <Text color="green">{branch}</Text>
        </>
      ) : null}
      <Text dimColor> build</Text>
    </Box>
  );
}
