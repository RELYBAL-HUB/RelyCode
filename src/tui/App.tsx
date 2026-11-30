import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, useApp, useInput } from 'ink';
import type { LanguageModel } from 'ai';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runDoctor, formatDoctorReport } from '../ai/doctor.js';
import { estimateCost, formatCost, formatTokens, ZERO_USAGE, type TokenUsage } from '../ai/cost.js';
import { runAgent, type ChatMessage } from '../ai/router.js';
import { buildSystemPrompt } from '../ai/systemPrompt.js';
import { defaultConfig, isFolderTrusted, loadConfig, saveConfig, trustFolder, type PermissionMode, type RelyCodeConfig } from '../config/store.js';
import { listRepoFiles } from '../tools/glob.js';
import { buildToolSet, executeToolCall } from '../tools/registry.js';
import {
  graphifyReport,
  hallmarkReport,
  humanize,
  ponytailReport,
  reaReport,
  scraplingReport,
  skillPrompt,
  SKILLS,
  tasteReport,
} from '../tools/skills.js';
import type { ApprovalDecision, ApprovalRequest } from '../tools/types.js';
import { ApprovalPrompt } from './ApprovalPrompt.js';
import { ContextPanel } from './ContextPanel.js';
import { MessageStream, type TranscriptItem } from './MessageStream.js';
import { Onboarding } from './Onboarding.js';
import { PromptInput, type Suggestion } from './PromptInput.js';
import { SessionHeader } from './SessionHeader.js';
import { StatusBar } from './StatusBar.js';
import { TrustPrompt } from './TrustPrompt.js';
import { WelcomeBanner } from './WelcomeBanner.js';

const execFileAsync = promisify(execFile);

export interface AppProps {
  cwd?: string;
  config?: RelyCodeConfig;
  configPath?: string;
  skipOnboarding?: boolean;
  skipTrust?: boolean;
  /** Test hook: skip repo scanning and git subprocesses. */
  skipSessionInfo?: boolean;
  /** Test hook: provide the file list instead of scanning the workspace. */
  files?: string[];
  modelFactory?: (config: RelyCodeConfig) => LanguageModel;
  onExit?: (code: number) => void;
}

const COMMANDS: Array<{ name: string; detail: string }> = [
  { name: '/model', detail: 'Choose provider & model' },
  { name: '/init', detail: 'Generate RELYCODE.md rules' },
  { name: '/clear', detail: 'Clear conversation' },
  { name: '/compact', detail: 'Compress chat history' },
  { name: '/cost', detail: 'Show token & cost estimate' },
  { name: '/undo', detail: 'Restore last local snapshot' },
  { name: '/doctor', detail: 'Run self-diagnostics' },
  { name: '/help', detail: 'Show all commands' },
  ...SKILLS.map((skill) => ({ name: skill.command, detail: `${skill.name} — ${skill.description}` })),
  { name: '/exit', detail: 'Quit RelyCode' },
];

let itemCounter = 0;
function nextId(prefix = 'item'): string {
  itemCounter += 1;
  return `${prefix}-${itemCounter}`;
}

export function App(props: AppProps) {
  const cwd = props.cwd ?? process.cwd();
  const { exit } = useApp();
  const [config, setConfig] = useState<RelyCodeConfig>(props.config ?? defaultConfig());
  const [loaded, setLoaded] = useState(Boolean(props.config));
  const [trusted, setTrusted] = useState(
    Boolean(props.skipTrust) || Boolean(props.config && isFolderTrusted(props.config, cwd)),
  );
  const [trustIndex, setTrustIndex] = useState(0);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingMarkComplete, setOnboardingMarkComplete] = useState(true);
  const [mode, setMode] = useState<PermissionMode>(config.mode);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [input, setInput] = useState('');
  const inputRef = useRef('');
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [usage, setUsage] = useState<TokenUsage>(ZERO_USAGE);
  const [approval, setApproval] = useState<ApprovalRequest | null>(null);
  const [approvalIndex, setApprovalIndex] = useState(0);
  const [correctionMode, setCorrectionMode] = useState(false);
  const [correction, setCorrection] = useState('');
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [menuSuppressed, setMenuSuppressed] = useState(false);
  const [files, setFiles] = useState<string[]>(props.files ?? []);
  const [branch, setBranch] = useState<string | undefined>();
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [shellCount, setShellCount] = useState(0);

  const messagesRef = useRef<ChatMessage[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const approvalResolverRef = useRef<((decision: ApprovalDecision) => void) | null>(null);
  const toolItemsRef = useRef<Map<string, string>>(new Map());
  const sessionApprovedRef = useRef<Set<string>>(new Set());
  const lastToggleRef = useRef(0);
  const configRef = useRef(config);
  const modeRef = useRef(mode);
  configRef.current = config;
  modeRef.current = mode;

  const addInfo = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setTranscript((items) => [...items, { id: nextId(kind), kind, text }]);
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      const current = props.config ?? (await loadConfig(props.configPath));
      if (!active) return;
      configRef.current = current;
      setConfig(current);
      setLoaded(true);
      setMode(current.mode);
      const folderTrusted = Boolean(props.skipTrust) || isFolderTrusted(current, cwd);
      setTrusted(folderTrusted);
      setShowOnboarding(
        folderTrusted && (props.skipOnboarding ? false : !current.onboardingComplete),
      );
    };
    void init();
    return () => {
      active = false;
    };
  }, [cwd, props.config, props.configPath, props.skipOnboarding, props.skipTrust]);

  useEffect(() => {
    if (props.skipSessionInfo) return;
    let active = true;
    void listRepoFiles(cwd)
      .then((result) => active && setFiles(result))
      .catch(() => undefined);
    void execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, windowsHide: true })
      .then(({ stdout }) => active && setBranch(stdout.trim() || undefined))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [cwd, props.skipSessionInfo]);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(timer);
  }, [busy]);

  const updateInput = useCallback((value: string) => {
    inputRef.current = value;
    setInput(value);
    setSuggestionIndex(0);
    setMenuSuppressed(false);
  }, []);

  const appendInput = useCallback((chunk: string) => {
    inputRef.current += chunk;
    setInput(inputRef.current);
    setSuggestionIndex(0);
    setMenuSuppressed(false);
  }, []);

  const requestApproval = useCallback(
    (request: ApprovalRequest) =>
      new Promise<ApprovalDecision>((resolve) => {
        approvalResolverRef.current = resolve;
        setApproval(request);
        setApprovalIndex(0);
        setCorrectionMode(false);
        setCorrection('');
      }),
    [],
  );

  const resolveApproval = useCallback((decision: ApprovalDecision) => {
    setApproval(null);
    setCorrectionMode(false);
    setCorrection('');
    const resolver = approvalResolverRef.current;
    approvalResolverRef.current = null;
    resolver?.(decision);
  }, []);

  const changeMode = useCallback(
    (next: PermissionMode) => {
      modeRef.current = next;
      setMode(next);
      const updated = { ...configRef.current, mode: next };
      configRef.current = updated;
      setConfig(updated);
      void saveConfig(updated, props.configPath).catch(() => undefined);
    },
    [props.configPath],
  );

  const finishOnboarding = useCallback(
    (next: RelyCodeConfig) => {
      configRef.current = next;
      setConfig(next);
      modeRef.current = next.mode;
      setMode(next.mode);
      setShowOnboarding(false);
      void saveConfig(next, props.configPath).catch(() => undefined);
      addInfo(`Ready. Provider: ${next.provider} · Model: ${next.model}. Type /help for commands.`);
    },
    [props.configPath, addInfo],
  );

  const suggestions = useMemo<Suggestion[]>(() => {
    if (!loaded || menuSuppressed || busy) return [];
    if (input.startsWith('/') && !input.includes('\n')) {
      const query = input.slice(1).toLowerCase();
      return COMMANDS.filter((command) => command.name.slice(1).startsWith(query)).map((command) => ({
        label: command.name,
        detail: command.detail,
      }));
    }
    const match = /(?:^|\s)@([\w./\\-]*)$/.exec(input);
    if (match) {
      const query = match[1]!.toLowerCase();
      return files
        .filter((file) => file.toLowerCase().includes(query))
        .slice(0, 8)
        .map((file) => ({ label: `@${file}`, detail: 'file' }));
    }
    return [];
  }, [input, files, loaded, menuSuppressed, busy]);

  const runCommand = useCallback(
    async (raw: string): Promise<boolean> => {
      const [name, ...rest] = raw.slice(1).trim().split(/\s+/);
      const ctx = {
        cwd,
        signal: abortRef.current?.signal,
        snapshotsDir: undefined,
      };
      const gate = {
        mode: modeRef.current,
        handler: loaded ? requestApproval : undefined,
        ctx,
        sessionApproved: sessionApprovedRef.current,
      };
      switch (name) {
        case 'help':
          addInfo(
            [
              'RelyCode commands:',
              ...COMMANDS.map((command) => `  ${command.name.padEnd(10)} ${command.detail}`),
              '',
              'Keys: Shift+Tab cycles mode · Esc interrupts · @ for files · / for commands · ↑/↓ history',
            ].join('\n'),
          );
          return true;
        case 'clear':
          setTranscript([]);
          messagesRef.current = [];
          setUsage(ZERO_USAGE);
          addInfo('Conversation cleared.');
          return true;
        case 'cost': {
          const cost = estimateCost(configRef.current.provider, configRef.current.model, usage);
          addInfo(
            `Tokens: ${formatTokens(usage.inputTokens)} in / ${formatTokens(usage.outputTokens)} out (${formatTokens(usage.inputTokens + usage.outputTokens)} total) · Estimated cost: ${formatCost(cost)} (local estimate)`,
          );
          return true;
        }
        case 'compact': {
          const old = messagesRef.current;
          if (old.length <= 4) {
            addInfo('Conversation is already short — nothing to compact.');
            return true;
          }
          const compacted = [old[0]!, ...old.slice(-3)];
          messagesRef.current = compacted;
          addInfo(`Compacted ${old.length} messages to ${compacted.length} locally (no API call).`);
          return true;
        }
        case 'undo': {
          const result = await executeToolCall('Undo', rest.length ? { target_path: rest.join(' ') } : {}, ctx, gate);
          addInfo(result.output, result.isError ? 'error' : 'info');
          return true;
        }
        case 'doctor': {
          const checks = await runDoctor(configRef.current, cwd);
          addInfo(formatDoctorReport(checks));
          return true;
        }
        case 'ponytail':
          addInfo(await ponytailReport(cwd));
          return true;
        case 'hallmark':
          addInfo(await hallmarkReport(cwd));
          return true;
        case 'rea':
          addInfo(await reaReport(cwd, rest.join(' ')));
          return true;
        case 'graphify':
          addInfo(await graphifyReport(cwd));
          return true;
        case 'taste':
          try {
            addInfo(await tasteReport(rest[0] ?? ''));
          } catch (error) {
            addInfo(`Taste failed: ${(error as Error).message}`, 'error');
          }
          return true;
        case 'scrapling':
          try {
            addInfo(await scraplingReport(rest[0] ?? '', rest[1]));
          } catch (error) {
            addInfo(`Scrapling failed: ${(error as Error).message}`, 'error');
          }
          return true;
        case 'humanizer': {
          const text = rest.join(' ');
          if (text && text.startsWith('--local')) {
            addInfo(humanize(text.replace(/^--local\s*/, '')));
          } else {
            const prompt = skillPrompt('/humanizer', text);
            updateInput(prompt);
            addInfo('Humanizer prompt loaded. Edit it if needed, then press Enter.');
          }
          return true;
        }
        case 'last30days':
        case 'impeccable':
        case 'diagram': {
          const prompt = skillPrompt(name ? `/${name}` : '', rest.join(' '));
          updateInput(prompt);
          addInfo(`${name} prompt loaded. Edit it if needed, then press Enter.`);
          return true;
        }
        case 'init': {
          const found = await listRepoFiles(cwd);
          const highlights = found.filter((file) =>
            /^(package\.json|tsconfig\.json|README\.md|pyproject\.toml|Cargo\.toml|go\.mod|requirements\.txt)$/i.test(file),
          );
          const content = [
            '# RelyCode Project Rules',
            '',
            'Generated locally by `/init`. Edit freely to match your team conventions.',
            '',
            '## Project overview',
            `- Workspace: ${cwd}`,
            `- Detected entry files: ${highlights.join(', ') || 'none'}`,
            `- File count (gitignored files excluded): ${found.length}`,
            '',
            '## Conventions',
            '- Read before you write. Keep changes small and focused.',
            '- Match the existing style, naming and test framework.',
            '- Run the project tests and typecheck before declaring work complete.',
            '- Never commit secrets, API keys or generated artifacts.',
            '',
            '## Privacy',
            '- RelyCode stores no telemetry. Snapshots stay in ~/.relycode/snapshots/.',
            '',
          ].join('\n');
          const result = await executeToolCall(
            'Write',
            { path: 'RELYCODE.md', content },
            ctx,
            gate,
          );
          setTranscript((items) => [
            ...items,
            {
              id: nextId('tool'),
              kind: 'tool',
              label: 'Write(RELYCODE.md)',
              status: result.isError ? 'error' : 'done',
              output: result.output,
              diff: result.diff,
            },
          ]);
          return true;
        }
        case 'model':
          setOnboardingMarkComplete(configRef.current.onboardingComplete);
          setShowOnboarding(true);
          return true;
        case 'exit':
          props.onExit?.(0);
          exit();
          return true;
        default:
          return false;
      }
    },
    [cwd, loaded, requestApproval, addInfo, usage, props, exit],
  );

  const submit = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busy || !loaded) return;
      updateInput('');
      setHistory((items) => [...items, trimmed].slice(-50));
      setHistoryIndex(-1);
      if (trimmed.startsWith('/')) {
        const handled = await runCommand(trimmed);
        if (handled) return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);
      setElapsed(0);
      setTranscript((items) => [...items, { id: nextId('user'), kind: 'user', text: trimmed }]);
      const nextMessages: ChatMessage[] = [
        ...messagesRef.current,
        { role: 'user', content: trimmed },
      ];
      messagesRef.current = nextMessages;
      const streamId = nextId('assistant');
      let streamedText = '';
      let toolCount = 0;
      setTranscript((items) => [...items, { id: streamId, kind: 'assistant', text: '' }]);
      try {
        const current = configRef.current;
        const system = await buildSystemPrompt({ cwd, mode: modeRef.current, config: current });
        const tools = buildToolSet({
          mode: modeRef.current,
          handler: requestApproval,
          ctx: { cwd, signal: controller.signal },
          sessionApproved: sessionApprovedRef.current,
        });
        const result = await runAgent({
          config: current,
          messages: nextMessages,
          system,
          signal: controller.signal,
          tools,
          modelFactory: props.modelFactory,
          events: {
            onText: (delta) => {
              streamedText += delta;
              setTranscript((items) =>
                items.map((item) =>
                  item.id === streamId && item.kind === 'assistant'
                    ? { ...item, text: item.text + delta }
                    : item,
                ),
              );
            },
            onToolCall: (name, args, id) => {
              toolCount += 1;
              if (name === 'Bash') setShellCount((count) => count + 1);
              const toolId = nextId('tool');
              toolItemsRef.current.set(id, toolId);
              const preview = name === 'Bash' ? String(args.command ?? '') : String(args.path ?? '');
              setTranscript((items) => [
                ...items,
                {
                  id: toolId,
                  kind: 'tool',
                  label: `${name}(${preview})`,
                  status: 'running',
                },
              ]);
            },
            onToolResult: (name, output, id) => {
              const toolId = toolItemsRef.current.get(id);
              setTranscript((items) =>
                items.map((item) => {
                  if (item.kind === 'tool' && item.id === toolId) {
                    return {
                      ...item,
                      status: output.startsWith('User declined') || output.includes('failed:') ? 'error' : 'done',
                      output: `${name}: ${output}`,
                    };
                  }
                  return item;
                }),
              );
            },
          },
        });
        const assistantText = result.text || streamedText;
        if (assistantText.trim()) {
          messagesRef.current = [...nextMessages, { role: 'assistant', content: assistantText }];
        }
        setUsage((current) => ({
          inputTokens: current.inputTokens + result.usage.inputTokens,
          outputTokens: current.outputTokens + result.usage.outputTokens,
        }));
        if (!streamedText.trim() && toolCount === 0) {
          setTranscript((items) =>
            items.map((item) =>
              item.id === streamId && item.kind === 'assistant'
                ? { ...item, text: '(no response)' }
                : item,
            ),
          );
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setTranscript((items) =>
          items.map((item) =>
            item.id === streamId && item.kind === 'assistant'
              ? { ...item, text: `Error: ${message}` }
              : item,
          ),
        );
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [busy, loaded, updateInput, runCommand, cwd, requestApproval, props.modelFactory],
  );

  const exitApp = useCallback(
    (code: number) => {
      props.onExit?.(code);
      exit();
    },
    [props.onExit, exit],
  );

  useInput((keyInput, key) => {
    if (!trusted) {
      if (key.upArrow || key.downArrow) {
        setTrustIndex((index) => (index === 0 ? 1 : 0));
        return;
      }
      if (key.return) {
        if (trustIndex === 1) {
          exitApp(1);
          return;
        }
        void trustFolder(configRef.current, cwd, props.configPath)
          .then((updated) => {
            configRef.current = updated;
            setConfig(updated);
            setTrusted(true);
            setShowOnboarding(!props.skipOnboarding && !updated.onboardingComplete);
          })
          .catch(() => {
            setTrusted(true);
            setShowOnboarding(!props.skipOnboarding && !configRef.current.onboardingComplete);
          });
      }
      return;
    }
    if (showOnboarding) return;
    const shiftTab = key.tab || keyInput === '\u001b[Z';
    if (shiftTab) {
      // Some terminals emit both a tab key and the raw sequence; debounce so
      // one physical Shift+Tab never cycles twice.
      const now = Date.now();
      if (now - lastToggleRef.current > 80) {
        lastToggleRef.current = now;
        const order: PermissionMode[] = ['plan', 'ask', 'auto'];
        const next = order[(order.indexOf(modeRef.current) + 1) % order.length]!;
        changeMode(next);
        addInfo(`Mode: ${next === 'plan' ? 'plan (read-only)' : next === 'ask' ? 'ask edits' : 'auto-accept edits'}`);
      }
      return;
    }
    if (key.ctrl && keyInput === 'c') {
      exitApp(130);
      return;
    }
    if (key.escape) {
      if (approval) {
        resolveApproval({ kind: 'no', correction: 'Interrupted with Esc.' });
      } else if (busy) {
        abortRef.current?.abort();
      } else if (menuSuppressed) {
        setMenuSuppressed(false);
      } else if (suggestions.length) {
        setMenuSuppressed(true);
      }
      return;
    }
    if (approval) {
      if (keyInput === '1') resolveApproval({ kind: 'yes' });
      else if (keyInput === '2') resolveApproval({ kind: 'session' });
      else if (keyInput === '3') {
        setApprovalIndex(2);
        setCorrectionMode(true);
      } else if (key.return) {
        if (correctionMode) {
          resolveApproval({ kind: 'no', correction: correction || 'User requested a different approach.' });
        } else {
          resolveApproval(approvalIndex === 0 ? { kind: 'yes' } : approvalIndex === 1 ? { kind: 'session' } : { kind: 'no' });
        }
      } else if (key.upArrow) setApprovalIndex((i) => Math.max(0, i - 1));
      else if (key.downArrow) setApprovalIndex((i) => Math.min(2, i + 1));
      else if (correctionMode && key.backspace) setCorrection((value) => value.slice(0, -1));
      else if (correctionMode && keyInput && !key.ctrl && !key.meta) setCorrection((value) => value + keyInput);
      return;
    }
    if (busy) return;

    if (suggestions.length) {
      if (key.downArrow) {
        setSuggestionIndex((i) => (i + 1) % Math.min(suggestions.length, 8));
        return;
      }
      if (key.upArrow) {
        setSuggestionIndex((i) => (i - 1 + Math.min(suggestions.length, 8)) % Math.min(suggestions.length, 8));
        return;
      }
      if (key.return) {
        const selected = suggestions[suggestionIndex];
        if (!selected) return;
        if (inputRef.current.startsWith('/')) {
          updateInput('');
          setMenuSuppressed(true);
          void runCommand(selected.label);
        } else {
          const replaced = inputRef.current.replace(/@([\w./\\-]*)$/, selected.label);
          updateInput(`${replaced} `);
        }
        return;
      }
    }

    if (key.return) {
      void submit(inputRef.current);
      return;
    }
    if (key.upArrow && history.length) {
      const index = historyIndex < 0 ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(index);
      updateInput(history[index] ?? '');
      return;
    }
    if (key.downArrow && historyIndex >= 0) {
      const index = historyIndex + 1;
      if (index >= history.length) {
        setHistoryIndex(-1);
        updateInput('');
      } else {
        setHistoryIndex(index);
        updateInput(history[index] ?? '');
      }
      return;
    }
    if (key.backspace || key.delete) {
      updateInput(inputRef.current.slice(0, -1));
      return;
    }
    if (keyInput && !key.ctrl && !key.meta) appendInput(keyInput);
  });

  if (!trusted) {
    return (
      <Box flexDirection="column">
        <WelcomeBanner cwd={cwd} config={config} branch={branch} compact />
        <TrustPrompt cwd={cwd} selected={trustIndex} />
      </Box>
    );
  }

  if (showOnboarding) {
    return (
      <Box flexDirection="column">
        <Onboarding
          initialConfig={config}
          cwd={cwd}
          markComplete={onboardingMarkComplete}
          onComplete={finishOnboarding}
        />
      </Box>
    );
  }

  const firstUser = transcript.find((item) => item.kind === 'user') as { text: string } | undefined;
  const sessionTitle = firstUser
    ? firstUser.text.length > 40
      ? `${firstUser.text.slice(0, 40)}…`
      : firstUser.text
    : 'RelyCode';
  const contextTokens =
    usage.inputTokens + usage.outputTokens ||
    Math.ceil(JSON.stringify(transcript).length / 4);
  const modelBadge = `Build · ${config.model} · ${config.provider} · high`;

  return (
    <Box flexDirection="column" height="100%">
      <SessionHeader title={sessionTitle} branch={branch} />
      <Box flexDirection="row" flexGrow={1} minHeight={0}>
        <Box flexDirection="column" flexGrow={1} minHeight={0}>
          {transcript.length === 0 ? (
            <WelcomeBanner cwd={cwd} config={config} branch={branch} compact />
          ) : null}
          <Box flexDirection="column" flexGrow={1} minHeight={0}>
            <MessageStream items={transcript} thinking={busy} elapsedSeconds={elapsed} />
          </Box>
        </Box>
        <ContextPanel config={config} tokens={contextTokens} title={sessionTitle} />
      </Box>
      {approval ? (
        <ApprovalPrompt
          request={approval}
          selected={approvalIndex}
          correctionMode={correctionMode}
          correction={correction}
        />
      ) : null}
      <PromptInput
        value={input}
        mode={mode}
        busy={busy}
        suggestions={suggestions}
        suggestionIndex={suggestionIndex}
        modelBadge={modelBadge}
      />
      <StatusBar config={config} tokens={contextTokens} shellCount={shellCount} cwd={cwd} />
    </Box>
  );
}
