# Deploy the RelyCode web UI to Cloudflare Pages

This guide deploys the **browser UI only** at `https://code.relybal.com`. It assumes no
prior Cloudflare experience. The CLI (the `src/`, `tests/` and `package.json` files at the
repository root) is **not involved** — the web UI is pre-built static files in `web/`.

> **What gets published:** the contents of `web/` — `index.html`, `styles.css`, `app.js`,
> `_headers` and `_redirects`. Nothing is compiled, and there is no server or backend.

## 0. Before you start

- A Cloudflare account (free plan is fine): <https://dash.cloudflare.com/sign-up>.
- The repository: <https://github.com/RELYBAL-HUB/RelyCode>.
- A local clone, or just the `web/` folder, for direct upload.
- If you want `code.relybal.com`, access to the DNS zone for `relybal.com`
  (either in this Cloudflare account, or the ability to add a CNAME wherever DNS is hosted).

Pick **one** of the two deployment methods below. Method A is fastest; Method B gives you
automatic deploys on every git push.

---

## Method A — Direct upload (no Git connection)

1. Sign in at <https://dash.cloudflare.com>.
2. In the left sidebar choose **Workers & Pages** → **Create** → **Pages** tab →
   **Upload assets**.
3. Enter a project name, for example `relycode-web`, then drag in **the contents of the
   `web/` folder** (or use *Select folder* and choose `web`). `index.html` must end up at
   the **root** of the deployment — not inside a nested `web/` directory.
   - You may leave `web/README.md` out of the upload; it is documentation only.
   - Do **not** upload the repository root: that would publish `src/`, `tests/`,
     `package.json`, etc. by mistake.
4. Click **Deploy**. Within seconds you get a preview URL such as
   `https://relycode-web.pages.dev`. Open it and check that the chat UI loads.
5. To update the site later: open the project → **Deployments** → **Create a new
   deployment** → upload the `web/` folder again. Older deployments stay available
   for rollback.

**Optional CLI upload** (needs Node.js and `wrangler`):

```sh
npx wrangler pages deploy web --project-name=relycode-web
```

`wrangler` will ask you to log in on first use. The argument is the **folder**, not its
contents, so `web` is correct here.

---

## Method B — Git-connected build from the repository

Use this if you want pushing to GitHub to redeploy automatically.

1. In Cloudflare: **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Choose your Git provider (GitHub), authorize Cloudflare if prompted, and select
   `RELYBAL-HUB/RelyCode`.
3. On the **Build settings** screen use **exactly**:

   | Setting | Value | Why |
   | --- | --- | --- |
   | Production branch | `main` | Deploys on pushes to `main` |
   | Root directory | *leave blank* (`/`) | Build from the repo root |
   | Build command | `echo no-build` | No compilation is needed; this succeeds on Cloudflare's Linux build image |
   | Build output directory | `web` | The static files are already in this folder |
   | Node version | `20` (optional) | Harmless even though nothing is built |

   Do **not** use `npm install` / `npm run build` here: the repo's `package.json` builds
   and tests the **CLI**, not the website, and the web UI has zero dependencies.

4. Add **no environment variables or secrets**. The browser app never reads server-side
   config; the user's API key stays in their own `localStorage`.
5. Click **Save and Deploy**. Cloudflare runs `echo no-build`, then publishes `web/`.
6. Future pushes to `main` create a new production deployment automatically. Other
   branches get preview deployments (`<branch>.<project>.pages.dev`) if branch deploys
   are enabled in **Settings → Builds & deployment**.

### Alternative: a separate branch or folder

If you prefer to isolate the web UI:

- **Separate branch (e.g. `web-static`)** containing only the `web/` contents at its root:
  - Production branch: `web-static`
  - Root directory: *blank*
  - Build command: `echo no-build`
  - Build output directory: `.` (or `/`)
- **Separate folder inside the repo**: keep `web/` where it is and set
  Root directory = `web`, Build command = `echo no-build`, Build output directory = `.`.
  In this layout `_headers` and `_redirects` are already at the output root — leave them there.

In every variant, confirm in the deploy log that `_headers` and `_redirects` appear at
the top level of the published output.

---

## 1. Add the custom domain `code.relybal.com`

1. Open the Pages project → **Custom domains** → **Set up a custom domain**.
2. Type `code.relybal.com` and continue.
3. **If `relybal.com` is managed in the same Cloudflare account**, Cloudflare creates the
   DNS record for you — just confirm it.
4. **If DNS is hosted elsewhere** (or in a different Cloudflare account), add this record
   at the DNS provider:

   | Type | Name | Target / Value | Proxy |
   | --- | --- | --- | --- |
   | `CNAME` | `code` | `relycode-web.pages.dev` (the exact value Cloudflare shows in step 2) | Proxied (orange cloud) recommended; DNS-only also works |

   Use the full record name `code.relybal.com` if your DNS provider expects a fully
   qualified name. Do **not** add an `A` record as well. Cloudflare may ask you to add a
   `TXT` verification record when the zone is in a different account — add it exactly
   as shown.
5. Wait for the certificate to be issued. The domain shows **Active** in the dashboard
   when DNS and TLS are ready (usually minutes, occasionally several hours for a new CNAME).
6. Visit <https://code.relybal.com> and confirm the UI loads over HTTPS.

> **Important for Ollama users:** the page origin is exactly `https://code.relybal.com`.
> Anyone running local Ollama must start it with
> `OLLAMA_ORIGINS=https://code.relybal.com` (no trailing slash), or `OLLAMA_ORIGINS=*`
> for local development. A LAN address such as `http://192.168.x.x:11434` will be blocked
> as mixed content on an HTTPS page; `http://localhost:11434` works.

---

## 2. Headers, caching and security

The `web/_headers` file is deployed with the site and is applied by Cloudflare Pages
automatically. It sets:

- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy`, and a restrictive `Content-Security-Policy`.
- `Cache-Control: no-cache` for `index.html`, so UI updates appear on reload.
- Short-lived caching (`max-age=3600`) for `styles.css` and `app.js`.

The CSP uses `connect-src 'self' https: http://localhost:* http://127.0.0.1:*` because
this is a BYOK app: the browser must be allowed to reach whichever provider or proxy the
user configures. **No requests go to any RelyCode-controlled endpoint.** If you want to
lock this down to specific APIs, replace the `connect-src` directive in `web/_headers`
with an explicit host list and redeploy. Plain-HTTP proxies on non-local hosts will be
blocked unless you add them there — HTTPS proxies are preferred.

There are no analytics scripts, trackers, third-party fonts, images or CDNs anywhere in
`web/`. Do not add them if you want to preserve the zero-telemetry guarantee.

---

## 3. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Blank page / `404` at `/` | Wrong output directory — `index.html` was nested under `/web` on the deployed site | Set Build output directory to `web` (Method B), or upload the *contents* of `web/` (Method A), then redeploy |
| `404` after visiting a sub-path and refreshing | No route matched (the UI has a single page) | The app is served at `/`; there is intentionally no catch-all rewrite because Cloudflare applies redirects even when an asset exists, which would break `styles.css` and `app.js` |
| Security headers missing | `_headers` missing or not at the output root | Check **Deployments → deployment → Asset changes** and redeploy with `_headers` present |
| Styles or script return `index.html` instead of CSS/JS | A `/* /index.html 200` catch-all was added to `_redirects`, or an asset is missing | Remove the catch-all rule (Cloudflare follows redirects even when an asset exists); check that `styles.css` and `app.js` are at the output root |
| Stale UI after redeploy | Browser cache | Hard-refresh; `index.html` is set to `no-cache`, so a normal reload should also work |
| API call shows *Failed to fetch* | Provider CORS policy | Use OpenRouter (browser CORS supported), Anthropic (RelyCode sends the required direct-browser-access header), local Ollama with the correct `OLLAMA_ORIGINS`, or a custom proxy you control. OpenAI/Gemini/DeepSeek/Groq may block direct browser calls — the UI says so in its help text |
| Ollama: blocked / CORS error | Ollama not started with a permissive origin, or a LAN IP used on HTTPS | `OLLAMA_ORIGINS=https://code.relybal.com` (or `*`) and `http://localhost:11434` |
| Anthropic returns 400 | Missing direct-browser-access header | RelyCode sends `anthropic-dangerous-direct-browser-access: true`; if a proxy strips it, use the direct Anthropic endpoint |
| `401` / `429` from a provider | Invalid key or rate limit | Check the key in the sidebar (keys never leave the browser) and the provider's quota |
| Build fails with `echo no-build: not found` | A Windows-style shell was used | Cloudflare builds on Linux; if you use a custom command, use `true` instead. Do not replace it with `npm run build` — that builds the CLI |
| Custom domain shows *Pending DNS* | CNAME target wrong or DNS not propagated | Use the exact `*.pages.dev` target shown in Cloudflare, allow time for propagation, and check for conflicting `A`/`CNAME` records |
| API key or chat disappeared | Browser data was cleared, or **Delete all local data** was used | This is by design — everything lives in `localStorage` only. There is no server-side recovery |

---

## 4. Verify the deployment

1. Open `https://code.relybal.com` in a private window.
2. Complete the first-run panel: choose a provider, model and (unless using Ollama) API key.
3. Send a short message and confirm tokens stream in, code blocks have **Copy** buttons,
   and **Esc** stops the stream.
4. Reload the page: settings and chat should still be there (same browser profile).
5. Open DevTools → Network and confirm the only external request is to your chosen LLM
   provider — there should be no analytics or RelyCode API calls.
6. Check the sidebar links: `npx relycode` install docs and the GitHub repository.
