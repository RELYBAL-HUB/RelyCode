# RelyCode

**Open-source AI coding agent · Claude Code style TUI · Powered by RELYBAL**

[![No Sign-In](https://img.shields.io/badge/No%20Sign--In-required-0f766e?style=flat-square)](https://relybal.com)
[![Zero Telemetry](https://img.shields.io/badge/Zero%20Telemetry-guaranteed-0f766e?style=flat-square)](https://relybal.com)
[![MIT Licensed](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)
[![CI](https://github.com/RELYBAL-HUB/RelyCode/actions/workflows/ci.yml/badge.svg)](https://github.com/RELYBAL-HUB/RelyCode/actions/workflows/ci.yml)
[![Powered by RELYBAL](https://img.shields.io/badge/Powered%20by-RELYBAL-0f766e?style=flat-square)](https://relybal.com)

> **No Sign-In · Zero Telemetry · MIT Licensed · Powered by RELYBAL**

RelyCode is a production-grade, model-agnostic coding agent for your terminal.
It reproduces the feel of Claude Code — rounded welcome banner, bottom prompt,
`@file` autocomplete, slash commands, inline diffs, `1 / 2 / 3` approvals,
`Shift+Tab` modes and `Esc` to interrupt — while remaining completely open,
local and private.

- GitHub: <https://github.com/RELYBAL-HUB/RelyCode>
- Website: <https://relybal.com>
- Browser interface: <https://code.relybal.com>

---

## Table of contents

1. [Product promises](#product-promises)
2. [Install](#install)
3. [30-second quickstart](#30-second-quickstart)
4. [Using the TUI](#using-the-tui)
5. [Slash commands](#slash-commands)
6. [Configuration & providers](#configuration--providers)
7. [Print mode & scripting](#print-mode--scripting)
8. [Browser interface (code.relybal.com)](#browser-interface-coderelybalcom)
9. [Self-testing guide](#self-testing-guide)
10. [Building standalone binaries](#building-standalone-binaries)
11. [Publishing & website integration](#publishing--website-integration)
12. [Cloudflare Pages deployment](#cloudflare-pages-deployment)
13. [Troubleshooting FAQ](#troubleshooting-faq)
14. [Contributing & license](#contributing--license)

---

## Product promises

1. **Zero sign-in required.** Download, install and run. No RELYBAL account,
   no email, no cloud profile — ever.
2. **Zero surveillance & zero telemetry.** No analytics, no tracking pixels,
   no background pings. All config (`~/.relycode/config.json`, mode `0600`)
   and undo snapshots (`~/.relycode/snapshots/`) stay on your machine.
3. **True BYOK & local-first.** Anthropic, OpenAI, Google Gemini, OpenRouter,
   DeepSeek and Groq via your own key, or 100% offline/free with local
   [Ollama](https://ollama.com) at `http://localhost:11434`.
4. **Self-sufficient UX.** One-command install, an interactive 30-second
   setup, clear errors and built-in `/doctor` — no support ticket needed.

---

## Install

### Option A — desktop application (no terminal needed)

Download the native app for your system from the
[latest release](https://github.com/RELYBAL-HUB/RelyCode/releases/latest):

| System | File |
| --- | --- |
| Windows 11 | `relycode-desktop-win-x64.exe` |
| macOS Apple Silicon | `relycode-desktop-macos-arm64` |
| Linux x64 | `relycode-desktop-linux-x64` |

An Intel macOS build can be added once a dedicated Intel runner is available.

On macOS/Linux, make it executable and open it:

```bash
chmod +x ./relycode-desktop-linux-x64
./relycode-desktop-linux-x64
```

On Windows, double-click `relycode-desktop-win-x64.exe`.

The desktop app is a native window built with Rust and Tauri. It uses the same
interface as `code.relybal.com`, keeps settings in your browser storage inside
the app, and sends requests only to the provider you choose. Windows may show a
SmartScreen warning and macOS may show a Gatekeeper warning because the build is
unsigned. You can still open it from the warning dialog.

The terminal CLI in the next section remains available as a fallback.

### Option B — one-line terminal install

Paste one line. It downloads the right binary from the public GitHub Release,
installs it for your user account, and adds it to PATH. No Node.js, no build
tools, no account. Then open a new terminal, go to any folder, and run `relycode`.

Windows (PowerShell):

```powershell
irm https://raw.githubusercontent.com/RELYBAL-HUB/RelyCode/main/install.ps1 | iex; relycode
```

macOS or Linux:

```bash
curl -fsSL https://raw.githubusercontent.com/RELYBAL-HUB/RelyCode/main/install.sh | sh && relycode
```

If `relycode` is still not recognised, close and reopen the terminal. The
installer adds a user PATH entry, and Windows only reads that at terminal
startup. You can also run the binary directly from `%LOCALAPPDATA%\RelyCode`
on Windows or `~/.local/bin` on macOS/Linux.

The installer detects your system and picks Windows x64, macOS Apple Silicon,
macOS Intel or Linux x64 automatically. It installs to `%LOCALAPPDATA%\RelyCode`
on Windows and `~/.local/bin` on macOS/Linux.

### Option C — standalone terminal binary (manual download)

Download the file for your OS from the
[latest release](https://github.com/RELYBAL-HUB/RelyCode/releases/latest):

| OS | Asset |
| --- | --- |
| Windows x64 | `relycode-win-x64.exe` |
| macOS Apple Silicon | `relycode-macos-arm64` |
| macOS Intel | `relycode-macos-x64` |
| Linux x64 | `relycode-linux-x64` |

Then, on macOS/Linux:

```bash
chmod +x ./relycode-linux-x64
./relycode-linux-x64
```

On Windows, run `relycode-win-x64.exe` from PowerShell, CMD or Windows Terminal.

### Option C — from source (contributors)

```bash
git clone https://github.com/RELYBAL-HUB/RelyCode.git
cd RelyCode
npm install
npm run build
node dist/index.js
```

---

## 30-second quickstart

1. `cd` into a project folder and run `relycode`.
2. **Trust prompt:** confirm you trust the files in this folder (just like Claude Code).
3. **Setup wizard:** choose a provider with `↑/↓`:
   - **Ollama (local / free)** — no key. Start Ollama first:
     `ollama serve` and `ollama pull qwen2.5-coder:7b` in another terminal.
   - Any hosted provider — paste your own API key, stored locally with `0600` permissions.
4. Choose a model and press Enter. You are ready.
5. Type a task, e.g. `> @src/server.ts Add health-check logging` and press Enter.

Keys:

| Key | Action |
| --- | --- |
| `Enter` | Send message / confirm selection |
| `Shift+Tab` | Cycle `plan` → `ask edits` → `auto-accept edits` |
| `Esc` | Interrupt the stream, child process or approval |
| `↑ / ↓` | Command history or menu navigation |
| `1 / 2 / 3` | Approve, approve for the session, or correct |
| `Ctrl+C` | Quit |

---

## Using the TUI

- **Welcome banner** shows the working directory, active provider/model, Git
  branch and tips.
- **Bottom prompt** is a live Ink component with `@file` fuzzy autocomplete
  (respects `.gitignore`, `node_modules` and `.git`) and a `/` command palette.
- **Tool rows** render as `⏺ Read(src/server.ts)`, `⏺ Search(...)`,
  `⏺ Update(...)` with a coloured unified diff (red `-`, green `+`, line numbers).
- **Approvals** appear inline:

  ```text
  ❯ 1. Yes
    2. Yes, and don't ask again for this session
    3. No, and tell RelyCode what to do differently
  ```

  Choosing `3` expands an inline text box for your correction.
- **Thinking spinner**: `✻ Thinking… (4s · esc to interrupt)`.
- **Status bar**:
  `[Mode: Ask Edits] | Model: <provider/model> | Tokens: 1.8k | $0.004 | RELYBAL Zero-Telemetry`

### Permission modes

| Mode | Behaviour |
| --- | --- |
| `⏸ plan mode` | Read-only research and planning. No writes or shell commands. |
| `⏵ ask edits` (default) | Preview diff/command and wait for your approval. |
| `⏵⏵ auto-accept edits` | File edits apply automatically; dangerous shell commands still require approval. |

Destructive commands (`rm -rf /`, fork bombs, forced pushes, disk formatting,
etc.) are blocked regardless of mode. Paths outside the workspace are rejected.
Shell commands have a timeout and are killed on `Esc`.

---

## Slash commands

| Command | What it does |
| --- | --- |
| `/model` | Interactive provider & model selector, including API key entry and Ollama check |
| `/init` | Scans the repo and writes a `RELYCODE.md` rulebook (fallback compatible with `CLAUDE.md`) |
| `/clear` | Clears conversation history and the viewport |
| `/compact` | Compresses long history locally (no API call) to save tokens |
| `/cost` | Shows input/output tokens and a local price estimate |
| `/undo` | Restores the last edit from a local snapshot |
| `/doctor` | Diagnostics: runtime, Git, config permissions, provider/Ollama reachability |
| `/help` | Lists all commands and keys |
| `/exit` | Quit |

`RELYCODE.md` (or `CLAUDE.md`) in your project root is loaded into the system
prompt and overrides default behaviour.

---

## Built-in skills

RelyCode includes ten original skills inspired by popular community Claude Code
skills. They are available as slash commands in the CLI and as buttons in the
web/desktop sidebar under **Skills**. No third-party source code is copied.

| Command | What it does |
| --- | --- |
| `/ponytail` | Scans the project for unused exports and unreferenced files |
| `/hallmark` | Finds AI-looking UI patterns such as gradients, glows, emoji labels and filler copy |
| `/last30days` | Loads a recent-research prompt that asks for sources and refuses to invent facts |
| `/humanizer` | Rewrites text in plain human language; add `--local` for an offline rewrite pass |
| `/impeccable` | Loads a focused frontend review prompt for fixing AI-looking interfaces |
| `/rea` | Explains how a feature is built by locating entry points and relevant code |
| `/graphify` | Builds a Mermaid dependency graph from local imports |
| `/taste` `URL` | Extracts colors, fonts and headings from a public page as design cues |
| `/scrapling` `URL [tag]` | Fetches a page and extracts its text content |
| `/diagram` | Loads a prompt that produces a clean branded Mermaid diagram |

Network skills call the URL directly and never send data through RELYBAL.
This browser-based desktop build may hit provider CORS limits; OpenRouter,
Anthropic and local Ollama are the most reliable paths.

## Configuration & providers

Config is a single local JSON file:

```text
~/.relycode/config.json       # mode 0600
~/.relycode/snapshots/        # local undo history
```

```json
{
  "version": 1,
  "provider": "ollama",
  "model": "qwen2.5-coder:7b",
  "apiKeys": {},
  "baseUrls": {},
  "mode": "ask",
  "trustedFolders": [],
  "onboardingComplete": true,
  "maxTokens": 8192
}
```

Environment variables are also accepted (no config file needed):

| Provider | Variable |
| --- | --- |
| Anthropic | `ANTHROPIC_API_KEY` |
| OpenAI | `OPENAI_API_KEY` |
| Google Gemini | `GOOGLE_GENERATIVE_AI_API_KEY` |
| OpenRouter | `OPENROUTER_API_KEY` |
| DeepSeek | `DEEPSEEK_API_KEY` |
| Groq | `GROQ_API_KEY` |
| Ollama | none (local, free) |

You can set a custom OpenAI-compatible endpoint (e.g. a local proxy) per
provider through `baseUrls`. For Ollama the default is
`http://localhost:11434/v1`.

**Ollama offline setup:**

```bash
ollama pull qwen2.5-coder:7b
relycode --provider ollama --model qwen2.5-coder:7b
```

---

## Print mode & scripting

Run one prompt without the TUI:

```bash
relycode -p "Explain the auth flow in this repository"
```

By default print mode is read-only (`plan`). To allow file edits non-interactively:

```bash
relycode -p "Add a health endpoint" -y
```

Other flags:

```text
-v, --version          print version
-m, --model <id>       override model for this run
--provider <name>      override provider for this run
--cwd <dir>            workspace directory
--doctor               run diagnostics and exit
--skip-onboarding      bypass the first-run wizard
```

---

## Browser interface (code.relybal.com)

A dependency-free, no-build browser UI lives in [`web/`](web/) and is designed
for Cloudflare Pages at **<https://code.relybal.com>**.

- No account, no server, no backend, no telemetry. API keys and chat stay in
  `localStorage` and can be deleted with one button.
- BYOK for all supported providers; local Ollama via its OpenAI-compatible `/v1`.
- Streaming responses, stop button, Esc cancellation, code blocks with copy buttons.
- OpenRouter, Anthropic (with the required browser-access header) and local
  Ollama work directly from the browser. For OpenAI/Gemini/DeepSeek/Groq, direct
  browser calls may be blocked by CORS — use the optional custom proxy URL field
  or the CLI. Ollama must be started with
  `OLLAMA_ORIGINS=https://code.relybal.com`.

Preview locally:

```bash
npx serve web       # or: python -m http.server 8080 -d web
```

Deployment: see [`docs/cloudflare-pages.md`](docs/cloudflare-pages.md) and the
section below.

---

## Self-testing guide

Verify everything locally **before** publishing.

### 1. Automated tests

```bash
npm install
npm run verify      # typecheck + lint + 23 tests + production build
npm test            # tests only
npm run test:watch  # watch mode
```

What is covered:

- `tests/tools.test.ts` — exact-string `Update`, diff generation, snapshot
  rollback (`/undo`), file creation undo, path sandbox, `.gitignore` filtering,
  grep/read chunking, dangerous-command blocking, timeout/AbortSignal, and
  permission gatekeeper policy.
- `tests/router.test.ts` — mocked AI SDK streaming, token usage, tool-call
  execution and continuation, cost estimate. No API key or network required.
- `tests/tui.test.tsx` — welcome banner/status bar, `Shift+Tab` mode cycling,
  slash palette and `/help`, `@file` fuzzy autocomplete, first-run trust prompt,
  and `Esc` aborting an active stream.

### 2. Local dry-run with `npm link`

```bash
cd /path/to/RelyCode
npm run build
npm link                       # registers the `relycode` command globally

mkdir -p /tmp/test-project
cd /tmp/test-project
echo '{"name":"dummy"}' > package.json
relycode
```

Checklist inside the TUI:

1. **First run:** trust prompt appears; accept. The setup wizard opens.
2. **Ollama path:** choose Ollama, press Enter through the local check, select
   `qwen2.5-coder:7b`. With Ollama running, ask it to explain the project.
3. **API-key path:** run `relycode`, choose `/model`, pick Anthropic/OpenAI/etc.,
   paste a test key, select a model, and send a short prompt.
4. **Autocomplete:** type `/` → command palette; type `@pack` → `package.json`
   suggestion; Enter injects it.
5. **Rules:** run `/init` → `RELYCODE.md` is created with a previewed diff.
6. **Modes:** press `Shift+Tab` and confirm the label cycles plan → ask → auto.
   In plan mode, ask for an edit — it must be refused.
7. **Approval:** in ask mode, ask for a file edit, try `1`, then `2`, then `3`
   with a correction. Confirm the diff renders in green/red with line numbers.
8. **Undo:** make a deliberately bad edit, run `/undo`, confirm the file is
   restored from `~/.relycode/snapshots/`.
9. **Interrupt:** start a long answer or shell command, press `Esc`, confirm it
   stops.
10. **Doctor:** run `/doctor` or `relycode --doctor` and confirm zero telemetry
    line plus provider reachability.

Clean up: `npm unlink -g relycode` from the repo directory.

### 3. Standalone binary verification

Install Bun (<https://bun.sh/install>), then:

```bash
npm run build:binaries
ls -lh dist/bin
```

Test in a clean folder without Node.js on PATH:

```powershell
# Windows
$env:Path = "C:\Windows\System32"
.\dist\bin\relycode-win-x64.exe --version
.\dist\bin\relycode-win-x64.exe --doctor
```

```bash
# macOS / Linux
env -i PATH=/usr/bin:/bin ./dist/bin/relycode-linux-x64 --version
env -i PATH=/usr/bin:/bin ./dist/bin/relycode-linux-x64 --doctor
```

Each binary should print `1.0.0`, run diagnostics and open the TUI without
requiring a Node.js installation.

---

## Building standalone binaries

`scripts/build-binaries.mjs` cross-compiles four targets with
`bun build --compile`:

```text
dist/bin/relycode-win-x64.exe
dist/bin/relycode-macos-arm64
dist/bin/relycode-macos-x64
dist/bin/relycode-linux-x64
```

The release workflow does this automatically on every `v*` tag.

---

## Publishing & website integration

### GitHub open-source setup (`RELYBAL-HUB/relycode`)

- Repository: <https://github.com/RELYBAL-HUB/RelyCode> (public, MIT).
- `.github/workflows/ci.yml` runs typecheck, lint, tests and build on every PR.
- `.github/workflows/release.yml` runs on a `v1.0.0`-style tag: verifies,
  compiles all binaries, publishes to npm (if `NPM_TOKEN` is configured) and
  attaches the four binaries to the GitHub Release.

To publish a release:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Add `NPM_TOKEN` in **Settings → Secrets and variables → Actions** for npm
publishing. Binaries and GitHub Releases work without it.

Current state: the `v1.0.6` GitHub Release with CLI and desktop binaries is live. The npm
publish step was skipped because the configured token cannot write to the
`relycode` package on the registry. To enable `npx relycode`, provide a valid
npm token with publish rights for that package name (or a scoped package you
own). Until then, use the one-command download in the Install section.

### Adding RelyCode to relybal.com

[`website-snippet/RelyCodeOpenSource.astro`](website-snippet/RelyCodeOpenSource.astro)
is a drop-in Astro + Tailwind + TypeScript section for the existing Open Source
page alongside *Cards* and *RelyMind*. It includes the exact status badge
`Published · Developer Tools · Free & Open Source` and the no-sign-in callout
`No account required · Zero telemetry · Direct download or npx relycode`.

```astro
---
import RelyCodeOpenSource from '../components/RelyCodeOpenSource.astro';
---
<RelyCodeOpenSource />
```

Props: `compact?: boolean`, `showInstall?: boolean`. See
[`website-snippet/README.md`](website-snippet/README.md) for Tailwind content
glob and integration details. Do not add analytics scripts to this section.

---

## Cloudflare Pages deployment

Full guide: [`docs/cloudflare-pages.md`](docs/cloudflare-pages.md).

**Direct upload (easiest):**

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Upload assets**.
2. Project name: `relycode-web`. Upload the **`web/` folder** (the files
   `index.html`, `styles.css`, `app.js`, `_headers`, `_redirects`).
3. Deploy. Add a custom domain `code.relybal.com` (CNAME to the Pages domain).

**Git-connected:**

- Build command: `echo no-build`
- Build output directory: `web`
- Root directory: `/`

No secrets or environment variables are required; the browser app is entirely
client-side and stores everything locally.

---

## Troubleshooting FAQ

**`relycode` is not recognised after `npm i -g`.**
Your npm global bin directory is not on PATH. Run `npm bin -g` (or
`npm prefix -g`) and add the reported `bin` folder to PATH, then reopen the
terminal. Alternatively use the one-command download above or a standalone binary.

**Setup says Ollama is not reachable.**
Start it with `ollama serve` and pull a model: `ollama pull qwen2.5-coder:7b`.
Check `curl http://localhost:11434/api/tags`. In the browser UI, Ollama also
requires `OLLAMA_ORIGINS=https://code.relybal.com` (or `*` for local testing).

**"requires an API key" error.**
Run `/model`, paste the key for that provider, or export the matching
environment variable from the table above. Keys are never sent to RELYBAL.

**An edit failed with "Could not find the exact string".**
Re-read the file (`@file` or the Read tool) and provide a unique snippet. If
there are many identical matches, set `replace_all: true`.

**How do I revert a bad edit?**
Run `/undo`. Snapshots are local files under `~/.relycode/snapshots/`.

**`Shift+Tab` does not work in my terminal.**
Some terminals capture it. You can change mode by editing `"mode"` in
`~/.relycode/config.json` (`plan`, `ask`, `auto`) and restarting.

**Did RelyCode send my code anywhere?**
No. Requests go only to the provider you selected (or localhost for Ollama).
There is no analytics code, no telemetry endpoint and no background process.

**Windows antivirus flags the `.exe`.**
Unsigned binaries sometimes trigger heuristics. Verify the checksum against
the GitHub Release, or download the Windows binary from the Release page.

**Browser UI cannot reach OpenAI/Gemini directly.**
That is a provider CORS restriction, not a RelyCode bug. Use OpenRouter,
Anthropic with the built-in browser header, local Ollama, the CLI, or the
custom proxy URL field.

---

## Contributing & license

See [CONTRIBUTING.md](CONTRIBUTING.md) for a beginner-friendly guide. Issues:
<https://github.com/RELYBAL-HUB/RelyCode/issues>.

Licensed under the [MIT License](LICENSE). Copyright © 2026 RELYBAL.
