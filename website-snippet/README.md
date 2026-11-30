# RelyCode Open Source — Astro snippet

A drop-in Astro section for the relybal.com Open Source page, styled to sit alongside the existing Cards and RelyMind sections. No external components, fonts, or scripts are imported.

## Integration

1. Copy `RelyCodeOpenSource.astro` into your Astro site, e.g. `src/components/RelyCodeOpenSource.astro`.
2. Ensure Tailwind scans that location (the default `./src/**/*.{astro,html,js,jsx,ts,tsx}` content glob covers it). If you moved the file elsewhere, add that path to Tailwind's `content` config.
3. Import and render it on the Open Source page:

```astro
---
import RelyCodeOpenSource from '../components/RelyCodeOpenSource.astro';
---

<RelyCodeOpenSource />
```

Optional props:

```astro
<!-- Tighter vertical spacing -->
<RelyCodeOpenSource compact />

<!-- Section only: hide commands and direct binaries -->
<RelyCodeOpenSource showInstall={false} />
```

Defaults: `compact = false`, `showInstall = true`.

## Tailwind requirements

Uses only core Tailwind utilities — no custom theme or plugin configuration is needed:

- Colors: `zinc` (950/900/800/700/600/500/400/300/200/100) and `teal` (200/300/400), including opacity modifiers like `border-teal-400/25` and `bg-teal-400/[0.06]`.
- Layout/spacing: `flex`, `grid`, `max-w-6xl`, `mx-auto`, `px-*`, `py-*`, `gap-*`, `divide-y`, `overflow-hidden`.
- Typography: `font-mono`, `text-[11px]`, `text-sm`, `tracking-[0.14em]`, `tracking-tight`, `underline`, `underline-offset-4`.
- Borders/radii: `rounded`, `rounded-lg`, `rounded-full`, `border`, `border-t`, `hover:` and `focus-visible:` variants.

Arbitrary values (`text-[11px]`, `tracking-[0.18em]`, `bg-teal-400/[0.06]`) require JIT, which is standard in Tailwind v3+ and v4. The small scoped `<style>` block only adds a focus outline and scrollbar styling; everything else is Tailwind.

## Privacy note

Do **not** add analytics, tracking pixels, telemetry, or third-party scripts around this component. It makes no network requests by itself; the only JavaScript is an optional copy-to-clipboard enhancement, and the commands remain selectable without it. Links point to GitHub and code.relybal.com only.
