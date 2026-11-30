/**
 * Local-only configuration store.
 *
 * Everything lives under `~/.relycode`. No network calls, no analytics, no
 * account. Config files are written with 0600 permissions (best effort on
 * platforms that do not implement POSIX modes, e.g. Windows).
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, chmod, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_MODEL_ID,
  DEFAULT_PROVIDER,
  type ProviderId,
} from './models.js';

export type PermissionMode = 'plan' | 'ask' | 'auto';

export interface RelyCodeConfig {
  version: number;
  provider: ProviderId;
  model: string;
  apiKeys: Partial<Record<ProviderId, string>>;
  baseUrls: Partial<Record<ProviderId, string>>;
  mode: PermissionMode;
  trustedFolders: string[];
  onboardingComplete: boolean;
  maxTokens: number;
}

export const CONFIG_VERSION = 1;

export function defaultConfig(): RelyCodeConfig {
  return {
    version: CONFIG_VERSION,
    provider: DEFAULT_PROVIDER,
    model: DEFAULT_MODEL_ID,
    apiKeys: {},
    baseUrls: {},
    mode: 'ask',
    trustedFolders: [],
    onboardingComplete: false,
    maxTokens: 8192,
  };
}

/** Respect RELYCODE_HOME for tests / portable installs; default to ~/.relycode. */
export function getConfigDir(): string {
  return process.env.RELYCODE_HOME
    ? path.resolve(process.env.RELYCODE_HOME)
    : path.join(os.homedir(), '.relycode');
}

export function getConfigPath(): string {
  return path.join(getConfigDir(), 'config.json');
}

export function getSnapshotsDir(): string {
  return path.join(getConfigDir(), 'snapshots');
}

async function ensurePrivateDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await chmod(dir, 0o700).catch(() => undefined);
}

/** Merge stored values over defaults, tolerating older/corrupt config files. */
export function normalizeConfig(input: unknown): RelyCodeConfig {
  const base = defaultConfig();
  if (!input || typeof input !== 'object') return base;
  const raw = input as Partial<RelyCodeConfig>;
  const mode: PermissionMode =
    raw.mode === 'plan' || raw.mode === 'ask' || raw.mode === 'auto'
      ? raw.mode
      : base.mode;
  return {
    ...base,
    ...raw,
    version: CONFIG_VERSION,
    mode,
    apiKeys: { ...base.apiKeys, ...(raw.apiKeys ?? {}) },
    baseUrls: { ...base.baseUrls, ...(raw.baseUrls ?? {}) },
    trustedFolders: Array.isArray(raw.trustedFolders) ? raw.trustedFolders : [],
    maxTokens:
      typeof raw.maxTokens === 'number' && raw.maxTokens > 0
        ? raw.maxTokens
        : base.maxTokens,
  };
}

export async function loadConfig(configPath: string = getConfigPath()): Promise<RelyCodeConfig> {
  try {
    const text = await readFile(configPath, 'utf8');
    return normalizeConfig(JSON.parse(text));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return defaultConfig();
    // A corrupt config must never brick startup; start fresh.
    return defaultConfig();
  }
}

export async function saveConfig(
  config: RelyCodeConfig,
  configPath: string = getConfigPath(),
): Promise<void> {
  const dir = path.dirname(configPath);
  await ensurePrivateDir(dir);
  const temp = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  await chmod(temp, 0o600).catch(() => undefined);
  await rename(temp, configPath);
  await chmod(configPath, 0o600).catch(() => undefined);
}

export async function updateConfig(
  patch: Partial<RelyCodeConfig>,
  configPath: string = getConfigPath(),
): Promise<RelyCodeConfig> {
  const current = await loadConfig(configPath);
  const next = normalizeConfig({ ...current, ...patch });
  await saveConfig(next, configPath);
  return next;
}

/** Stable, non-reversible fingerprint so raw paths are never persisted. */
export function folderFingerprint(cwd: string): string {
  return createHash('sha256').update(path.resolve(cwd)).digest('hex').slice(0, 16);
}

export function isFolderTrusted(config: RelyCodeConfig, cwd: string): boolean {
  return config.trustedFolders.includes(folderFingerprint(cwd));
}

export async function trustFolder(
  config: RelyCodeConfig,
  cwd: string,
  configPath: string = getConfigPath(),
): Promise<RelyCodeConfig> {
  const fingerprint = folderFingerprint(cwd);
  if (config.trustedFolders.includes(fingerprint)) return config;
  return updateConfig(
    { trustedFolders: [...config.trustedFolders, fingerprint] },
    configPath,
  );
}

/** Used by `/doctor`: verify config location is writable and private-ish. */
export async function inspectConfigFile(configPath: string = getConfigPath()): Promise<{
  path: string;
  exists: boolean;
  mode: string | null;
  writable: boolean;
}> {
  try {
    const info = await stat(configPath);
    return {
      path: configPath,
      exists: true,
      mode: (info.mode & 0o777).toString(8).padStart(3, '0'),
      writable: Boolean(info.mode & 0o222),
    };
  } catch {
    return { path: configPath, exists: false, mode: null, writable: true };
  }
}

export { chmod, mkdir, readFile, stat, writeFile };
