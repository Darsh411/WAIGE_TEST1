# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Dev Commands

```bash
npm run dev          # Start Vite dev server (http://localhost:5173)
npm run build        # Type-check (tsc -b) then Vite production build
npm run lint         # ESLint across the project
npm run preview      # Preview production build locally
npx tsc -b --noEmit  # Type-check only (strict: noUnusedLocals, noUnusedParameters)
```

## Architecture

**Stack**: React 19 + TypeScript 6 + Vite 8 + React Router 7. Pure CSS with custom properties — no Tailwind, no CSS-in-JS.

### Theme System (single-file theming)

All visual tokens live in `src/theme/tokens.css` and `src/index.css`. Changing theme requires editing only these files. The system supports:

- **Skins**: `body.ui-chaos` (neo-brutalist) and `body.ui-waige` (enterprise console, ported from `prototypes/mock-screens.html`) each re-skin the whole app from one file — `src/theme/chaos.css` / `src/theme/waige.css`. Same routes, pages and data; only the `<body>` class differs. Managed by `src/hooks/useUiMode.ts` (`'zen' | 'chaos' | 'waige'`, persisted at `pa.theme.ui`), toggled from the top bar. Default is `zen`, and removing the class fully restores it. Each skin pins its own fixed palette, so the light/dark and accent controls are hidden or inert while one is on.
- **Dark/light mode**: `body.light` class toggles all CSS variables
- **5 accent themes**: `body[data-accent="ocean|saffron|gold|maroon"]` (default is "zen" violet/mint)
- **10 font pairings**: `body[data-font="editorial|grotesk|classic|poppins|dm-sans|nunito|outfit|jakarta|raleway"]`
- **Text size accessibility**: `body.fs-lg` (1.12x) / `body.fs-xl` (1.25x) via zoom

Key CSS variables: `--ink`, `--text`, `--muted`, `--faint`, `--violet`, `--mint`, `--rose`, `--panel`, `--panel-2`, `--card-bg`, `--font-display`, `--font-body`, `--gradient-accent`.

### Layout

`DashboardLayout` wraps all authenticated pages: `TopBar` + collapsible `Sidebar` (wrapper pattern with `sidebar-wrap`) + scrollable content area.

Content is constrained to `--content-max-width` (1400px) by default, clamped with `min(…, 100%)` so it tracks the viewport rather than leaving dead margin on wide displays. Pages needing the full shell add the `wide-page` class to their root div, which takes `.content-wrap` to 100% via `:has()`. While the sidebar is collapsed the cap lifts by exactly the width the rail gives back (`--sidebar-width` − `--sidebar-width-collapsed`), so the reclaimed space reaches the content.

### Routing

`/` redirects to `/login`. After auth, navigates to `/dashboard`. All app pages are nested under `<DashboardLayout />` in `src/routes/AppRoutes.tsx`. Login flow is two-step: IdentityStep → PasswordStep.

### Sidebar Navigation

Defined as a `NAV_ITEMS` array in `src/nav/navItems.ts` — shared, so the sidebar and the top bar's global page search index the same tree. Items can be flat (with `path`) or grouped (with `children`). Only one group expands at a time.

The rail is minimised (60px) by default and expands on hover only — there is no pin control. It occupies real layout width, so opening it pushes the page content across. A wrapper div (`sidebar-wrap`) holds the flex space and the inner `sidebar` is `position: absolute` filling it.

Anything that differs between the two rail states must be animatable and run on the rail's own `--dur-normal`, or it snaps mid-transition. Discrete properties (`display`, `align-self`) cannot be transitioned at all and have to be designed out — labels use `opacity`/`transform`, submenus use `grid-template-rows: 1fr → 0fr`, and the icon centres via `transform` rather than a padding change. The active row's grey fill is scoped to `.expanded` so a filled box is never painted while the rail is resizing.

### Form Components

Reusable controlled components in `src/components/form/` with shared styles in `FormField.css`. All accept `label`, `value`, `onChange`, `disabled`/`readOnly`. Barrel-exported from `src/components/form/index.ts`. Use these for any new form to maintain consistency.

### Auth

`useAuth` hook in `src/hooks/useAuth.ts` manages a Bearer token in localStorage. `api.ts` configures Axios with request/response interceptors for the token. No backend connected yet — pages use static data.

### Glass Card Pattern

Most page content uses glass cards: `border: 1px solid var(--faint)`, `border-radius: var(--radius-lg)`, `background: var(--card-bg)`, `backdrop-filter: blur(12px)`. The `GlassCard` component wraps this with a header label and optional tag.

## Conventions

- CSS files are colocated with their component (e.g., `Dashboard.tsx` + `Dashboard.css`)
- Page-level animation: every page root uses `animation: fade-in 0.5s ease-out`
- Page title: `<h1 className="view-title">` with `font-family: var(--font-display)`
- Table pages: add `wide-page` class to the page root div for wider content
- Status chips: mint for success, amber for pending, rose for error
- Numbers in tables: `font-variant-numeric: tabular-nums` and right-aligned
- Google Fonts are loaded in `index.html` — add new fonts there first, then define the pairing rule in both `tokens.css` and `index.css`

## Environment

- API base URL: `VITE_API_BASE_URL` (defaults to `http://localhost:3000/api`)
- No `.env` file committed — create locally if needed
