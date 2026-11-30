# RelyCode web UI (`code.relybal.com`)

A static, dependency-free browser interface for [RelyCode](https://github.com/RELYBAL-HUB/RelyCode),
the open-source, model-agnostic AI coding agent powered by [RELYBAL](https://relybal.com).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | App shell: quiet sidebar, chat list, greeting, composer, line icons, dialogs |
| `styles.css` | Graphite theme with one warm accent, responsive layout, no gradients or glows |
| `app.js` | Streaming fetch/SSE client, local chats, model menu, settings and install dialogs |
| `_headers` | Cloudflare Pages security/CSP and cache headers |
| `_redirects` | Small Cloudflare Pages redirect rules (no catch-all that would shadow assets) |

No build step, no npm packages, no external fonts, images, analytics or CDNs.
Deploy the **contents of this folder** as the output directory.

Interface design pass informed by [unslop](https://github.com/heydamir/unslop) by
@heydamir, CC BY 4.0.

## Privacy

No sign-in, no account, no telemetry. API keys, settings and chat are stored only in
the browser's `localStorage`; requests go directly from the browser to the chosen LLM
provider (Anthropic, OpenAI, Google Gemini, OpenRouter, DeepSeek, Groq or local Ollama).
There is no RelyCode server or backend.

## Local preview

Serve this folder over HTTP (not `file://`, which breaks some browser APIs):

```sh
cd web
python3 -m http.server 8080
# then open http://localhost:8080
```

For local Ollama, start it with `OLLAMA_ORIGINS=*` while developing.

## Using the interface

- The first screen is a greeting and one input box, like a normal chat app.
- Click the model name in the input box to switch provider or model. Keys are
  managed in Settings from the user menu at the bottom of the sidebar.
- "Install on any computer" shows the one-line installers first:
  `irm https://raw.githubusercontent.com/RELYBAL-HUB/RelyCode/main/install.ps1 | iex; relycode`
  on Windows and `curl -fsSL https://raw.githubusercontent.com/RELYBAL-HUB/RelyCode/main/install.sh | sh && relycode`
  on macOS/Linux. Direct download commands are listed below them.
- New chat, search, chat history, file attachment, code copy buttons and transcript
  export all work in the browser. There is no sign-in step.

## Deployment

See [`docs/cloudflare-pages.md`](../docs/cloudflare-pages.md) for direct upload,
Git-connected builds (build command `echo no-build`, output directory `web`),
the `code.relybal.com` CNAME, and troubleshooting.

After every update, re-upload all files in this folder and purge the Cloudflare
cache. `_headers` sets `no-cache`, and the HTML uses a version query on the CSS
and JS files, so a hard refresh should load the new files immediately.
