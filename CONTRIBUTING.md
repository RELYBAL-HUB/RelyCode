# Contributing to RelyCode

Thank you for helping build an open-source coding agent that anyone can use
without an account and without being tracked. You do **not** need to be an
expert to contribute — documentation fixes, bug reports and small tests are
all valuable.

## Ground rules (non-negotiable)

1. **No sign-in. No accounts.** Never add a login, registration or cloud profile.
2. **Zero telemetry.** No analytics, trackers, usage pings or telemetry SDKs.
   Do not send any user data anywhere except to the LLM provider the user
   explicitly selected.
3. **Local-first.** Config lives in `~/.relycode/config.json` (0600) and
   snapshots in `~/.relycode/snapshots/`. Keep it that way.
4. **BYOK + offline.** Every provider must remain replaceable; Ollama must
   keep working with no key and no internet.
5. **Self-serve UX.** Clear errors and docs so users never need to contact
   anyone for help.

## Quick start for contributors

You need [Node.js](https://nodejs.org) 18+ (Node 22 recommended) and Git.

```bash
git clone https://github.com/RELYBAL-HUB/RelyCode.git
cd RelyCode
npm install
npm run verify      # typecheck + lint + tests + build
npm run dev         # run the TUI from TypeScript source
```

On Windows, use PowerShell or Git Bash; all commands are the same.

## Repository map

| Path | Purpose |
| --- | --- |
| `src/index.tsx` | CLI flags (`--version`, `--model`, `-p`, `--doctor`) |
| `src/config/` | Local config store and provider/model presets |
| `src/ai/` | AI SDK router, system prompt, cost estimate, diagnostics |
| `src/tools/` | Read, Search, List, Update, Write, Bash, Undo + permission gate |
| `src/tui/` | Ink/React components (welcome, prompt, approvals, status bar) |
| `tests/` | Vitest unit and TUI tests |
| `web/` | Browser interface served at `code.relybal.com` (no build step) |
| `website-snippet/` | Astro component for the relybal.com Open Source page |
| `docs/` | Deployment and integration guides |
| `.github/workflows/` | CI and tagged-release pipelines |

## Before you open a pull request

Run the full verification suite:

```bash
npm run verify
```

Then, if you changed TUI behaviour, try it yourself:

```bash
npm run dev -- --skip-onboarding
```

Use a scratch directory for experiments so you never damage a real project.
See the "Self-Testing Guide" in [README.md](README.md) for a full checklist.

## Code conventions

- TypeScript with ESM imports that include the `.js` extension.
- UI is **Ink + React** (`<Box>`, `<Text>`, `useInput`). Do not add
  `console.log`-driven interfaces.
- Every destructive tool must pass through `authorize()` in
  `src/tools/registry.ts`. Never bypass the permission gatekeeper.
- Prefer small, focused functions and add a test next to the behaviour you
  change.
- Never add a dependency that phones home or collects usage data.

## Commit messages and PRs

- Use short, imperative subjects: `fix: preserve undo history across restarts`.
- Describe what you tested (include the exact commands).
- Link the issue if there is one.
- Keep PRs focused; one idea per PR is much easier to review.

## Reporting bugs

Open an issue at <https://github.com/RELYBAL-HUB/RelyCode/issues> and include:

- OS, Node/Bun version and RelyCode version (`relycode --version`).
- Provider and model, and whether Ollama is local or remote.
- Minimal steps to reproduce and the exact error text.
- Output of `relycode --doctor` (redact API keys — they are never required).

## Security issues

Please report security problems privately to the maintainers via GitHub's
private vulnerability reporting for the repository. Do not paste keys or
private source code into public issues.

By contributing you agree that your work is licensed under the [MIT
License](LICENSE) and that RELYBAL may ship it as part of RelyCode.
