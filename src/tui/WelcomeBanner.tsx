import React from 'react';
import { Box, Text } from 'ink';
import { PROVIDERS } from '../config/models.js';
import type { RelyCodeConfig } from '../config/store.js';
import { PRODUCT_TAGLINE } from '../version.js';

export interface WelcomeBannerProps {
  cwd: string;
  config: RelyCodeConfig;
  branch?: string;
  compact?: boolean;
}

export function WelcomeBanner({ cwd, config, branch, compact = false }: WelcomeBannerProps) {
  const provider = PROVIDERS[config.provider]?.label ?? config.provider;
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor="cyan"
      paddingX={1}
      marginBottom={1}
    >
      <Text bold color="cyan">
        ✻ Welcome to RelyCode
      </Text>
      <Text dimColor>{PRODUCT_TAGLINE}</Text>
      {!compact && (
        <Box flexDirection="column" marginTop={1}>
          <Text>
            <Text dimColor> working dir </Text>
            <Text>{cwd}</Text>
            {branch ? (
              <>
                <Text dimColor> · branch </Text>
                <Text color="green">{branch}</Text>
              </>
            ) : null}
          </Text>
          <Text>
            <Text dimColor> model </Text>
            <Text color="yellow">{provider}/{config.model}</Text>
          </Text>
          <Text dimColor>
            tips: /help · /model · @file to add context · Shift+Tab to switch mode · Esc to interrupt
          </Text>
        </Box>
      )}
    </Box>
  );
}
