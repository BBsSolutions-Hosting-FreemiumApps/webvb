# Oikio freemiumapp

**Oikio: The Infinite Sandbox.** An interactive prototype of a viral, all-in-one agency. Describe what you need and a live
sandbox builds it: a webshop, a hosting setup, an email campaign or an AI agent. Everything is clickable.

Built with React 18, TypeScript (strict), Tailwind CSS v4, Framer Motion and Lucide. No backend: the engine is simulated in
the browser behind typed service ports, so real APIs can be connected one at a time. See [AGENTS.md](./AGENTS.md).

## Run it

```sh
cd oikio
npm install
npm run dev          # http://localhost:5173
```

To get a single file you can open straight from disk (or host anywhere):

```sh
npm run build:single # -> dist-single/index.html
```

## What is in it

**Hero.** "Oikio: The Infinite Sandbox." with a masked word-by-word reveal, pointer-parallax floating chips and a CTA that
scrolls to the sandbox and focuses the prompt.

**Live sandbox.** A terminal-style prompt (left) beside a live preview window (right).

- Mode selector: *Auto* detects the service from the prompt (try "Setup hosting architecture"), or pin one.
- Generate shows five narrated pipeline stages while a wireframe assembles itself; Stop or Esc cancels.
- Four interactive previews:
  - **Webdesign:** a storefront with a working cart, saved items, live accent colours, Desktop/Tablet/Phone widths that respond
    like real devices (container queries), a file structure with quality scores, and copyable code.
  - **Hosting:** the JSON response, live. Change region, edge cache, autoscale and the Pro-only anti-gravity compute and watch
    the JSON lines flash and the latency bars move.
  - **Email:** subject lines ranked by predicted opens, three tones of voice, desktop and phone rendering, SPF/DKIM/DMARC
    checks, copyable DNS records and a simulated test send.
  - **AI:** an agent you can talk to, with tool traces under each answer, plus its blueprint (tools, knowledge, guardrails).

**Services dashboard.** A bento grid. Select a card and it expands with a shared-layout morph; **Open in Sandbox** pins that
service, fills the prompt and glides you to the sandbox.

**Freemium path.** A tier pill is always in the navigation. Five free generations a day, shown as pips. A single gentle toast
when one is left. At zero, Generate becomes "Upgrade to continue". The **Upgrade to Pro** sheet (unlimited generations,
dedicated anti-gravity server power) opens from the navigation, the end-of-page band, the toast, or a locked setting. The
checkout is simulated and takes no payment.

## Layout

```
src/
  types/        domain + sandbox result types
  config/       services, plans, palettes, prompt suggestions
  lib/          intent routing, highlighting, hosting math, motion presets, storage
  services/     ports (types.ts), orchestrator, mock adapters, createServices()
  state/        sandbox reducer + context, entitlement (freemium), UI context
  hooks/        dialog behaviour, active section, clipboard
  components/   hero, sandbox (+ previews), services, upgrade, layout, ui
```

## Notes

- The page is light only on purpose, to match the brief (white canvas, zinc-50 sections, charcoal type).
- `prefers-reduced-motion` is honoured: transform and layout animations switch off.
- Mock content (shop names, contact counts, latencies, scores) is illustrative. The window is badged "Mock engine" and simulated figures say so.
