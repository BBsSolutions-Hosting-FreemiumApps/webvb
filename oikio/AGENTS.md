# AGENTS.md

Guide for AI coding agents (Claude Code, Cursor, and similar) working on **Oikio freemiumapp**. Read this first.

## What this is

An interactive front-end prototype of an all-in-one agency: hosting, email, generative webdesign and LLM solutions behind one
"infinite sandbox". Everything the user sees is real UI. Everything behind it (generation, provisioning, email setup,
billing) is **mocked in the browser** and sits behind four typed ports, so it can be replaced one at a time.

This project lives in `oikio/` and is independent of the events calendar app at the repository root.

## Commands

Run from `oikio/`.

| Command | Does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Dev server |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint (including react-hooks rules) |
| `npm test` | Vitest: logic units plus component flows that mount the real app |
| `npm run build` | Typecheck, then production build to `dist/` |
| `npm run build:single` | One self-contained `dist-single/index.html` that opens straight from disk |

Definition of done for any change: typecheck, lint, tests and build all pass.

## Layering (dependencies point down only)

```
components/   UI only. Reads state via hooks. Never imports from services/mock, never calls fetch.
state/        Reducers and React contexts. Pure logic in *.ts, providers in *Context.tsx.
services/     Ports (types.ts), orchestrator, adapters. Knows nothing about React components.
config/       Static data: services catalogue, plans, palettes. No icons, no classes.
lib/          Pure helpers (intent, highlight, hosting math, motion presets). No React state.
types/        Domain vocabulary. Imported by everyone, imports nothing.
```

Rules that keep this shippable:

- A component that needs data from the backend asks a **port** through `useServices()`, never a vendor SDK or URL.
- Results are a discriminated union on `kind` (`src/types/sandbox.ts`). `ResultPreview.tsx` switches exhaustively, so a new kind
  fails the build until it has a preview.
- Pure logic goes in `lib/` or `state/*.ts` with a colocated `*.test.ts`. Prefer testing there over testing through the DOM.
- Tailwind classes only (v4, tokens in `src/index.css`). Class names must be written out in full so the compiler can see them;
  do not build them with template strings. Per-service accent classes live in `components/services/serviceAccents.ts`.

## Where the backend plugs in

Search for every injection point with:

```sh
grep -rn "TODO: \[Agent Instruction\]" src
```

| Port (`src/services/types.ts`) | Mock adapter | Replace it with |
| --- | --- | --- |
| `LlmGateway` (`generateSite`, `generateEmailDraft`, `generateAgent`, `chat`) | `mock/mockLlm.ts` | Structured-output LLM calls that return the exact types in `types/sandbox.ts`; stream `chat` |
| `HostingProvisioner` (`provision`) | `mock/mockHosting.ts` | Your provisioning API: project, regions, TLS, DNS. Return a `HostingDeployment` |
| `EmailInfrastructure` (`authenticateDomain`, `sendTest`) | `mock/mockEmail.ts` | Email provider: SPF/DKIM/DMARC records, real deliverability checks, test send to the signed-in user |
| `BillingGateway` (`createCheckout`) | `mock/mockBilling.ts` | Hosted checkout; unlock Pro only after the provider's webhook confirms payment |

Steps to go live:

1. Create `src/services/live/{llm,hosting,email,billing}.ts` implementing the ports as thin `fetch` clients for your backend.
   Credentials stay server-side. Honour `ctx.signal` on every request and forward progress through `ctx.progress`.
2. Return them from `createServices()` in `src/services/createServices.ts` when `VITE_OIKIO_BACKEND === 'live'`
   (see `.env.example`). Keep mocks as the default so `npm run dev` works with no backend.
3. Run the same assertions against mock and live adapters (a contract test per port) so they cannot drift.
4. Delete the cosmetic delays by not copying them: mock latency lives only in `services/mock/runtime.ts`.

Two more seams that are not ports:

- **Freemium limit** (`state/entitlement.ts`): client-side and advisory. The server must own the tier and the daily counter and
  answer 429 at the limit. This module then becomes a cache of what the API reports.
- **Intent routing** (`lib/intent.ts`): a keyword scorer. Replace with a cheap model call and keep the scorer as the offline fallback.

## The sandbox pipeline

`state/SandboxContext.tsx` -> `services/orchestrator.ts#runSandbox` -> ports. Each run narrates five stages
(`understand`, `plan`, `compose`, `compile`, `render`) through `ctx.progress`; the terminal (`RunLog`) and the preview skeleton
render them live. A port may emit any stage in order. `AbortSignal` cancels a run (Stop button, Esc).

The sandbox opens on a pre-rendered **example** (`state/exampleState.ts`) flagged `isExample`; it never costs a generation.

## Design language

Apple-minimal: white canvas, `zinc-50` sections, charcoal ink, one quiet tint per service, glass only on floating surfaces
(navigation, toasts). Light only, by design (`color-scheme: light`).

- Motion comes from `lib/motion.ts` (springs, `EASE_APPLE`). The app is wrapped in `<MotionConfig reducedMotion="user">`.
- Content must be readable at rest: scroll reveals never start at opacity 0 (`components/ui/Reveal.tsx`).
- Service cards expand with Framer Motion shared layout (`layoutId` = `card-<id>`, `icon-<id>`, `title-<id>`). Keep ids in sync
  between `ServiceCard.tsx` and `ServiceExpanded.tsx`.
- Dialogs use `hooks/useDialogBehavior.ts` (Escape, focus trap, scroll lock, focus restore). Do not reimplement it.
- Every control needs a visible focus state and an accessible name. Colour is never the only carrier of meaning.

## Testing notes

- Component tests mount `<App services={createMockServices({ speed: 0 })} store={memoryStore} />`. `speed: 0` removes mock
  latency; the `store` prop replaces localStorage.
- `src/test/setup.ts` stubs the browser APIs jsdom lacks (`IntersectionObserver`, `scrollTo`, `scrollIntoView`).
