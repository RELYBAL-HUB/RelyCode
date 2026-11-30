/** `/doctor`: local self-diagnostics. Performs no analytics or background pings. */

import { execFile } from 'node:child_process';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { inspectConfigFile, getSnapshotsDir, type RelyCodeConfig } from '../config/store.js';
import { getApiKey, getBaseURL, PROVIDERS } from '../config/models.js';

const execFileAsync = promisify(execFile);

export type CheckStatus = 'ok' | 'warn' | 'fail';
export interface DoctorCheck {
  status: CheckStatus;
  label: string;
  detail: string;
}

async function checkGit(cwd: string): Promise<DoctorCheck> {
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd,
      windowsHide: true,
    });
    return { status: 'ok', label: 'Git', detail: `branch ${stdout.trim() || '(detached)'}` };
  } catch {
    return { status: 'warn', label: 'Git', detail: 'not a git repository or git not installed' };
  }
}

async function checkWriteAccess(dir: string): Promise<DoctorCheck> {
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const probe = path.join(dir, `.relycode-probe-${process.pid}`);
    await writeFile(probe, 'ok', { mode: 0o600 });
    await unlink(probe);
    return { status: 'ok', label: 'Local storage', detail: dir };
  } catch (error) {
    return { status: 'fail', label: 'Local storage', detail: (error as Error).message };
  }
}

async function checkProvider(config: RelyCodeConfig): Promise<DoctorCheck> {
  const provider = PROVIDERS[config.provider];
  const key = getApiKey(config.provider, config.apiKeys[config.provider]);
  if (provider.requiresApiKey && !key) {
    return {
      status: 'fail',
      label: 'Provider',
      detail: `${provider.label} key missing. Set ${provider.apiKeyEnv} or run /model.`,
    };
  }
  const baseURL = getBaseURL(config.provider, config.baseUrls[config.provider]);
  if (!baseURL) {
    return { status: 'fail', label: 'Provider', detail: 'No API base URL configured.' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4_000);
    const url = config.provider === 'ollama' ? baseURL.replace(/\/v1\/?$/, '') + '/api/tags' : baseURL;
    const response = await fetch(url, {
      method: 'GET',
      headers: config.provider === 'anthropic' ? { 'x-api-key': key ?? '' } : {},
      signal: controller.signal,
    });
    clearTimeout(timer);
    return {
      status: response.ok || response.status === 401 || response.status === 403 ? 'ok' : 'warn',
      label: 'Provider',
      detail: `${provider.label} reachable (HTTP ${response.status})`,
    };
  } catch (error) {
    return {
      status: 'warn',
      label: 'Provider',
      detail: `${provider.label} not reachable: ${(error as Error).message}`,
    };
  }
}

export async function runDoctor(config: RelyCodeConfig, cwd: string): Promise<DoctorCheck[]> {
  const nodeOk = Number(process.versions.node.split('.')[0]) >= 18;
  const configInfo = await inspectConfigFile();
  return [
    {
      status: nodeOk ? 'ok' : 'fail',
      label: 'Runtime',
      detail: `Node ${process.versions.node} (${process.platform}/${process.arch})`,
    },
    await checkGit(cwd),
    {
      status: configInfo.writable ? 'ok' : 'fail',
      label: 'Config',
      detail: `${configInfo.path} ${configInfo.exists ? `(mode ${configInfo.mode})` : '(not created yet)'}`,
    },
    await checkWriteAccess(getSnapshotsDir()),
    await checkProvider(config),
    {
      status: 'ok',
      label: 'Privacy',
      detail: 'Zero telemetry: no analytics, tracking or background pings',
    },
  ];
}

export function formatDoctorReport(checks: DoctorCheck[]): string {
  const icons: Record<CheckStatus, string> = { ok: '✓', warn: '!', fail: '✗' };
  return checks.map((check) => `${icons[check.status]} ${check.label}: ${check.detail}`).join('\n');
}
