# UX.md — machine-readable context for AI agents working on this site

Read this before designing, building, or reviewing anything in the K2Labs website repo.
Test your output on several real inputs before calling it done; one good result is an example, not an evaluation.

## What this site is

- Static Astro site for **K2Labs**, a research-first community lab (Kadayam, Tenkasi, Tier-3 India).
- GitHub Pages project site: base path `/k2labs-website`. **Every** internal path and asset carries that prefix.
- Bilingual: English at `/`, Tamil mirrored under `/ta/`. No build-time i18n framework — pages are duplicated per locale.
- Agent entry point: `public/llms.txt`; action manifest: `public/agents.json`.

## Brand tokens (tailwind.config.mjs)

| token | hex | use |
|---|---|---|
| brand-dark | #07101f | page background, panel backgrounds |
| brand-navy | #1D2E6E | borders, card edges, nav |
| brand-orange | #F26522 | primary accent, CTAs, disclosure dots |
| brand-sky | #5BB8D4 | secondary accent |
| brand-off | #F5F3EE | primary text on dark |
| brand-grey | #9ca3af | muted text |

Font: **Nunito** (400/600/700/800/900). Radii: cards `rounded-lg`, chips `rounded-full`.
Motion: respect `prefers-reduced-motion` (see `.exp` engine styles).

## 2027 design rules (adopted 2026-11)

1. **AI states, everywhere.** Any AI-generated surface must implement:
   - generating → *specific* progress text ("Reading the K2Labs knowledge base…"), never a bare spinner;
   - result with **Refine / Undo / Retry** adjacent to it;
   - answer first (2–3 sentences), "More" on demand;
   - error with a **next step**, not just a message;
   - a **non-AI fallback** (here: the site knowledge base always answers core facts).
2. **Disclose AI as a brand feature.** Reusable pattern in `src/components/Disclosure.astro`:
   - `variant="badges"` near heroes (EN/TA);
   - `variant="notice"` in the footer on every page;
   - `AI` chip on the chat head. Never pass AI off as human.
3. **Agents are users.** Every control needs a descriptive accessible name; no icon-only
   meaning; logical headings; narration text stays in the DOM. Actions are described in
   `public/agents.json`. Review key flows with a screen reader before shipping.
4. **Confirmation before irreversible actions.** Enrollment is the one semi-irreversible
   flow: named-button confirmation card ("Open enrollment form", echoing track + details,
   ≤400pt tall) — implemented in the chat; keep this rule for future flows.
5. **Adaptive widths.** No fixed widths; Tamil layouts are first-class (line-height 1.9),
   not an afterthought. Design compact and regular frames.
6. **Bilingual parity.** Every EN page has a TA mirror; nav, footer, badges, and chat all
   localize. Adding a page means touching both `src/pages/` and `src/pages/ta/`.

## Repo facts

- `src/components/Experience.astro` + `public/exp/engine.js`: narrated SVG stage player
  (play/prev/next/scrub/captions). Scenes live in `public/exp/<slug>/`.
- `src/components/Chat.astro` + `public/chat/chat.js`: Ask K2Labs assistant
  (KB-first, LaMini-Flan-T5-77M local model fallback).
- `src/config.ts`: single source of truth for the enrollment Google Form.
- Preview: `npm run build`, then symlink `dist` as a directory named `k2labs-website`
  and serve the parent (`python3 -m http.server 8766`) — serving `dist` at root breaks assets.
- Deploys: `origin` = Gitea on ai-lab (192.168.18.240), `github` = GitHub Pages.
## Performance & caching (polish pass)

- **Fonts self-hosted** — `public/fonts/`: Nunito variable (latin, 39K) + Noto Sans Tamil
  variable (tamil + latin subsets, unicode-range split). `BaseLayout.astro` preloads them
  (Tamil pair only on TA pages). No Google Fonts round-trips.
- **K2Cache** — `public/cache/k2cache.js` (defer, ~2K): IndexedDB `k2labs-cache` / store
  `files`, `fetchJson(url, ttl)` = stale-while-revalidate. Consumers: `tour.js`
  (beat script) and `chat.js` (knowledge base). Cache keys include the `?v=` param, so a
  content bump (`tour.json?v=4`) invalidates HTTP *and* IndexedDB in one move.
- **KB is data, not code** — `public/data/kb.json` (13 EN + 13 TA entries, tag-indexed),
  lazy-loaded on first question; chat.js dropped 19.2K → 13.1K.
- **Beat audio on demand** — exp `engine.js` sets `preload="none"` and loads the beat in
  `startAt`; ~1.4 MB of scene audio no longer downloads up front.
- **Mobile header** — ≤768px the nav flex-wraps into rows (no hidden horizontal swipe);
  `--header-h` is measured at runtime so padding always matches.
- **gh-pages backup dance (safe order)** — move `node_modules` and `dist` aside →
  `git checkout --orphan` → `git rm -rqf .` → `cp -R dist/. .` → `git add -A` → commit →
  `push -f github <tmp>:gh-pages` → `checkout main` → move deps back. `git rm -rqf .`
  deletes `.gitignore` from the worktree; without deps moved aside first, `add -A`
  commits node_modules into the branch.
- **Focus, motion, touch** — one global `:focus-visible` brand ring for every focusable
  control (component rules still win); `scroll-behavior: smooth` moved behind
  `prefers-reduced-motion: no-preference`; `@media (pointer: coarse)` gives dock buttons
  and the chat input/send ≥40–44px hit areas; `@media (max-height: 480px)` (landscape
  phones) clamps the chat log to 32vh, re-anchors the widget above the dock, and lets the
  tour controls scroll instead of wrapping the dock taller.
- **Tour M2 — spoken narration** — 🗣 toggle speaks each beat via `speechSynthesis`
  (`ta-IN`/`en-IN`, prefers `en-IN`/local `ta` voices). Two platform traps handled:
  Chrome loads voices async (`getVoices()` is `[]` for the first moments after load and a
  lang-only utterance ends in ~1s) so the first speak queues behind `voiceschanged` with a
  1.2s safety flush; and local macOS voices (Vani) read Latin fine but choke on Tamil
  script (utterance ends after ~1 token), so a degenerate end (<1.5s on >40 chars)
  re-speaks once through a romanised string. A beat whose voice outlives its timer is
  held via `onend` (capped at `dur+20s`, never stuck). Voice state persists in `k2tour:v1`.
- **Tour M3 — journey road map** — one dot per beat above the controls: done = teal,
  current = brand + glow, first dot of each chapter carries the chapter aria-label.
  Clicking a dot in the current chapter jumps to that beat; clicking one in another
  chapter navigates there and resumes (`?tour=next` handoff). The dock publishes its
  measured height as `--dock-h` (ResizeObserver) so the chat widget anchors above a
  wrapping dock at any width instead of overlapping it.
