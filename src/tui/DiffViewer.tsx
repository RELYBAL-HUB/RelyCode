import React from 'react';
import { Box, Text } from 'ink';

export interface DiffViewerProps {
  diff: string;
}

interface DiffRow {
  oldNo: number | null;
  newNo: number | null;
  sign: string;
  text: string;
}

function parseDiff(diff: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let oldLine = 0;
  let newLine = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('@@')) {
      const match = /@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (match) {
        oldLine = Number(match[1]);
        newLine = Number(match[2]);
      }
      rows.push({ oldNo: null, newNo: null, sign: ' ', text: line });
      continue;
    }
    if (line.startsWith('---') || line.startsWith('+++')) {
      rows.push({ oldNo: null, newNo: null, sign: ' ', text: line });
      continue;
    }
    if (line.startsWith('+')) {
      rows.push({ oldNo: null, newNo: newLine++, sign: '+', text: line.slice(1) });
    } else if (line.startsWith('-')) {
      rows.push({ oldNo: oldLine++, newNo: null, sign: '-', text: line.slice(1) });
    } else {
      rows.push({ oldNo: oldLine++, newNo: newLine++, sign: ' ', text: line.slice(1) });
    }
  }
  return rows;
}

export function DiffViewer({ diff }: DiffViewerProps) {
  const rows = parseDiff(diff);
  return (
    <Box flexDirection="column" marginLeft={2} marginY={1}>
      {rows.map((row, index) => {
        if (row.oldNo === null && row.newNo === null) {
          return (
            <Text key={index} dimColor>
              {row.text}
            </Text>
          );
        }
        const color = row.sign === '+' ? 'green' : row.sign === '-' ? 'red' : undefined;
        return (
          <Text key={index} color={color}>
            {String(row.oldNo ?? '').padStart(4, ' ')} {String(row.newNo ?? '').padStart(4, ' ')} {row.sign} {row.text}
          </Text>
        );
      })}
    </Box>
  );
}
