# RelyCode web UI (`code.relybal.com`)

A static, dependency-free browser interface for [RelyCode](https://github.com/RELYBAL-HUB/RelyCode),
the open-source, model-agnostic AI coding agent powered by [RELYBAL](https://relybal.com).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | App shell: sidebar, onboarding, chat, composer, status bar |
| `styles.css` | Dark terminal-inspired theme, responsive layout, inline SVG icons |
| `app.js` | Streaming fetch/SSE client, localStorage persistence, markdown renderer |
| `_headers` | Cloudflare Pages security/CSP and cache headers |
| `_redirects` | Small Cloudflare Pages redirect rules (no catch-all that would shadow assets) |

No build step, no npm packages, no external fonts, images, analytics or CDNs.
Deploy the **contents of this folder** as the output directory.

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

## Deployment

See [`docs/cloudflare-pages.md`](../docs/cloudflare-pages.md) for direct upload,
Git-connected builds (build command `echo no-build`, output directory `web`),
the `code.relybal.com` CNAME, and troubleshooting.
