import React, { useEffect, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import {
  PROVIDERS,
  PROVIDER_IDS,
  type ProviderId,
} from '../config/models.js';
import type { RelyCodeConfig } from '../config/store.js';
import { PRODUCT_TAGLINE } from '../version.js';

export interface OnboardingProps {
  initialConfig: RelyCodeConfig;
  cwd: string;
  onComplete: (config: RelyCodeConfig) => void;
  onCancel?: () => void;
  /** Set false when re-running the wizard from /model. */
  markComplete?: boolean;
}

type Step = 'provider' | 'key' | 'model' | 'checking';

export function Onboarding({ initialConfig, cwd, onComplete, markComplete = true }: OnboardingProps) {
  const [step, setStep] = useState<Step>('provider');
  const [providerIndex, setProviderIndex] = useState(() =>
    Math.max(0, PROVIDER_IDS.indexOf(initialConfig.provider)),
  );
  const [modelIndex, setModelIndex] = useState(0);
  const [apiKey, setApiKey] = useState(initialConfig.apiKeys[initialConfig.provider] ?? '');
  const [checkMessage, setCheckMessage] = useState('Checking local Ollama…');
  const providerId: ProviderId = PROVIDER_IDS[providerIndex]!;
  const provider = PROVIDERS[providerId];
  const models = provider.models;

  useEffect(() => {
    if (step !== 'checking') return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3_000);
    const run = async () => {
      try {
        const response = await fetch('http://localhost:11434/api/tags', {
          signal: controller.signal,
        });
        if (active) setCheckMessage(`Ollama reachable (HTTP ${response.status}).`);
      } catch {
        if (active) {
          setCheckMessage(
            'Ollama is not running yet. Start it with `ollama serve` and pull a model with `ollama pull qwen2.5-coder:7b`.',
          );
        }
      } finally {
        clearTimeout(timer);
      }
    };
    void run();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [step]);

  const finish = (modelId: string) => {
    onComplete({
      ...initialConfig,
      provider: providerId,
      model: modelId,
      onboardingComplete: markComplete ? true : initialConfig.onboardingComplete,
      apiKeys:
        apiKey.trim() && provider.requiresApiKey
          ? { ...initialConfig.apiKeys, [providerId]: apiKey.trim() }
          : initialConfig.apiKeys,
    });
  };

  useInput((input, key) => {
    if (step === 'provider') {
      if (key.upArrow) setProviderIndex((i) => (i - 1 + PROVIDER_IDS.length) % PROVIDER_IDS.length);
      else if (key.downArrow)
        setProviderIndex((i) => (i + 1) % PROVIDER_IDS.length);
      else if (key.return) {
        setModelIndex(0);
        setApiKey(initialConfig.apiKeys[providerId] ?? '');
        setStep(provider.requiresApiKey ? 'key' : 'checking');
      }
      return;
    }
    if (step === 'key') {
      if (key.return && apiKey.trim()) {
        setStep('model');
      } else if (key.backspace || key.delete) {
        setApiKey((value) => value.slice(0, -1));
      } else if (input && !key.ctrl && !key.meta) {
        setApiKey((value) => value + input);
      }
      return;
    }
    if (step === 'checking') {
      if (key.return) setStep('model');
      return;
    }
    if (step === 'model') {
      if (key.upArrow) setModelIndex((i) => (i - 1 + models.length) % models.length);
      else if (key.downArrow) setModelIndex((i) => (i + 1) % models.length);
      else if (key.return) finish(models[modelIndex]!.id);
    }
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="cyan" paddingX={1} marginBottom={1}>
      <Text bold color="cyan">
        {markComplete ? '✻ RelyCode setup — about 30 seconds' : '✻ Change provider & model'}
      </Text>
      <Text dimColor>{PRODUCT_TAGLINE}</Text>
      <Text dimColor>Workspace: {cwd}</Text>
      <Text dimColor>Everything you enter stays on this machine. No account, no telemetry.</Text>

      {step === 'provider' && (
        <Box flexDirection="column" marginTop={1}>
          <Text bold>1/3 Choose a provider</Text>
          {PROVIDER_IDS.map((id, index) => (
            <Text key={id} color={index === providerIndex ? 'green' : undefined}>
              {index === providerIndex ? '❯ ' : '  '}
              {PROVIDERS[id].label}
              {id === 'ollama' ? '  (free, 100% offline)' : ''}
            </Text>
          ))}
          <Text dimColor>↑/↓ to choose · Enter to continue</Text>
        </Box>
      )}

      {step === 'key' && (
        <Box flexDirection="column" marginTop={1}>
          <Text bold>2/3 Paste your {provider.label} API key (BYOK)</Text>
          <Text>  {'•'.repeat(Math.min(apiKey.length, 40)) || '_'}</Text>
          <Text dimColor>
            Get a key at {provider.keyHelpURL ?? provider.docsURL}. Stored in ~/.relycode/config.json (0600).
          </Text>
          <Text dimColor>Or set {provider.apiKeyEnv} in your environment. Press Enter when ready.</Text>
        </Box>
      )}

      {step === 'checking' && (
        <Box flexDirection="column" marginTop={1}>
          <Text bold>2/3 Checking local setup</Text>
          <Text color="yellow">{checkMessage}</Text>
          <Text dimColor>Press Enter to choose a model.</Text>
        </Box>
      )}

      {step === 'model' && (
        <Box flexDirection="column" marginTop={1}>
          <Text bold>3/3 Choose a model</Text>
          {models.map((model, index) => (
            <Text key={model.id} color={index === modelIndex ? 'green' : undefined}>
              {index === modelIndex ? '❯ ' : '  '}
              {model.label}
              {model.description ? ` — ${model.description}` : ''}
            </Text>
          ))}
          <Text dimColor>↑/↓ to choose · Enter to finish setup</Text>
        </Box>
      )}
    </Box>
  );
}
