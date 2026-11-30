import React from 'react';
import { Box, Text } from 'ink';
import { DiffViewer } from './DiffViewer.js';

export interface TextItem {
  id: string;
  kind: 'user' | 'assistant' | 'info' | 'error';
  text: string;
}

export interface ToolItem {
  id: string;
  kind: 'tool';
  label: string;
  status: 'running' | 'done' | 'error';
  output?: string;
  diff?: string;
}

export type TranscriptItem = TextItem | ToolItem;

export interface MessageStreamProps {
  items: TranscriptItem[];
  thinking?: boolean;
  elapsedSeconds?: number;
}

const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

function renderMarkdownText(text: string, id: string, color?: string) {
  let inCode = false;
  return text.split('\n').map((line, index) => {
    if (line.startsWith('```')) {
      inCode = !inCode;
      return (
        <Text key={`${id}-${index}`} dimColor>
          {line}
        </Text>
      );
    }
    if (inCode) {
      return (
        <Text key={`${id}-${index}`} color="cyan">
          {'  '}
          {line}
        </Text>
      );
    }
    if (line.startsWith('#')) {
      return (
        <Text key={`${id}-${index}`} bold>
          {line.replace(/^#+\s*/, '')}
        </Text>
      );
    }
    return (
      <Text key={`${id}-${index}`} color={color}>
        {line || ' '}
      </Text>
    );
  });
}

export function MessageStream({ items, thinking = false, elapsedSeconds = 0 }: MessageStreamProps) {
  return (
    <Box flexDirection="column" marginBottom={1}>
      {items.map((item) => {
        if (item.kind === 'tool') {
          const color = item.status === 'error' ? 'red' : item.status === 'running' ? 'yellow' : 'green';
          return (
            <Box key={item.id} flexDirection="column" marginBottom={1}>
              <Text color={color}>⏺ {item.label}</Text>
              {item.diff ? <DiffViewer diff={item.diff} /> : null}
              {item.output ? (
                <Box marginLeft={2} flexDirection="column">
                  {item.output.split('\n').slice(0, 20).map((line, index) => (
                    <Text key={index} dimColor>
                      {line}
                    </Text>
                  ))}
                  {item.output.split('\n').length > 20 ? <Text dimColor>… (truncated)</Text> : null}
                </Box>
              ) : null}
            </Box>
          );
        }
        if (item.kind === 'user') {
          return (
            <Box key={item.id} flexDirection="row" marginBottom={1}>
              <Box width={1} flexShrink={0}>
                <Text color="blue">▌</Text>
              </Box>
              <Box flexDirection="column" flexGrow={1} paddingLeft={1}>
                {renderMarkdownText(item.text, item.id, 'yellow')}
              </Box>
            </Box>
          );
        }
        const prefix = item.kind === 'error' ? '✗ ' : item.kind === 'info' ? '  ' : '';
        const color = item.kind === 'error' ? 'red' : item.kind === 'info' ? 'gray' : undefined;
        return (
          <Box key={item.id} flexDirection="column" marginBottom={1}>
            {prefix ? <Text color={color}>{prefix}</Text> : null}
            {renderMarkdownText(item.text, item.id)}
          </Box>
        );
      })}
      {thinking && (
        <Text color="yellow">
          {SPINNER[elapsedSeconds % SPINNER.length]} Thinking… ({elapsedSeconds}s · esc to interrupt)
        </Text>
      )}
    </Box>
  );
}
