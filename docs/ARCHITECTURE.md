# Portfolio System Architecture

This document summarizes the layered Next.js App Router architecture and the **Smart Island Navigation** system powering Abhishek Garg's portfolio.

## 1. Layered Application Architecture

Every backend feature strictly adheres to four isolated layers:

1. **Route Handlers (`src/app/api/**`)** — Parse HTTP requests, validate payloads/query params with Zod (`src/lib/validators/*`), invoke a service, and return the standard JSON envelope `{ success, data, error, meta }` via `src/lib/api.ts`. No Mongoose queries or business rules live inside route handlers.
2. **Service Layer (`src/services/*`)** — Orchestrates business logic, Upstash Redis caching (`getOrSet` + invalidation tags), multi-provider AI routing, audit logging, and safe sample fallbacks when MongoDB is not configured.
3. **Repository Layer (`src/repositories/*`) & Models (`src/models/*`)** — Encapsulates all Mongoose queries and schema definitions.
4. **Shared Constants, Validators & Types (`src/constants/*`, `src/lib/validators/*`, `src/types/*`)** — Single source of truth for route paths, cache keys, error codes, and Zod-inferred TypeScript types.

Environment configuration is validated once at startup through `src/config/env.ts`.

---

## 2. Smart Island Navigation System

The public navigation replaces traditional full-width multi-link bars and mobile hamburger menus with a data-driven **Smart Island Navigation** architecture built for zero horizontal overflow and zero wrapped links across `320px` to `4K`.

### Data Model & Configuration
- Stored inside the singleton `Settings` document (`settings.navigation`) and validated by `navigationConfigSchema` (`src/lib/validators/navigation.ts`).
- Configurable fields: `navItems` (`key`, `label`, `sectionId?`, `route?`, `icon`, `group`, `description`, `priority`, `visible`, `showInDock`), `navStyle` (`island` | `classic`), `maxPrimaryItems`, `ctaLabel`, `ctaTarget`, `showDotRail`, `showCommandPalette`, `showProgressRing`.
- Canonical groups: **Story**, **Work**, **Credentials**, **Writing**, **Connect**.
- Automatic filtering (`resolveVisibleNavItems` in `src/lib/navigation/filter.ts`): removes hidden items, sections without active content, and the Activity link when the Public Activity Calendar is disabled.
- Grounded sample config lives in `src/data/samples/navigation.sample.json`.

### Responsive Anatomy
| Viewport | Layout | Key Controls |
| --- | --- | --- |
| **Wide Desktop (`>= 1280px`)** | Floating glass pill + right-edge `DotRail` | Brand, active section + circular SVG scroll progress ring, Priority+ inline links, `More` dropdown, `MegaMenu` grid trigger, `Ctrl+K` Command Palette, Theme Toggle, Gradient CTA |
| **Desktop & Tablet (`768px–1279px`)** | Compact floating glass pill (no DotRail) | Priority+ `ResizeObserver` shrinks inline links cleanly into `More` so links never wrap |
| **Mobile (`< 768px`)** | Slim transparent top bar (no hamburger) + fixed bottom `MobileDock` + swipeable `MobileSheet` | Top bar shows logo, active section pill, and theme toggle; bottom dock pins 4 `showInDock` items + `More` with 44px+ tap targets and safe-area padding; `ChatbotWidget` offsets above the dock (`bottom-24 md:bottom-6`) |
| **Classic Fallback (`navStyle: 'classic'`)** | Full-width sticky bar (`ClassicNavbar`) | Reuses `PriorityLinks`, `MoreMenu`, `MegaMenu`, and `CommandPalette` |

### Key Hooks & Mechanics
- **`usePriorityNav`** (`src/hooks/use-priority-nav.ts`): Measures the available inline container width via `ResizeObserver` and hidden intrinsic item spans (re-measured on `document.fonts.ready`), delegating overflow calculation to pure `computePriorityOverflow`.
- **`useActiveSection`** (`src/hooks/use-active-section.ts`): Tracks visible sections on `/` using `IntersectionObserver` (`pickActiveSectionFromEntries`) and matches routes on non-home pages (`/activity`, `/articles`, `/projects`, `/contact`). Emits throttled updates to a polite `aria-live="polite"` region.
- **`useScrollDirection`** (`src/hooks/use-scroll-direction.ts`): Passive scroll listener throttled with `requestAnimationFrame`. Drives the floating island morph (collapsing after `80px` scroll-down, expanding on scroll-up, hover, or focus) and mobile dock auto-hide/reveal.
- **Lazy Command Palette** (`src/components/public/nav/command-palette.tsx`): Loaded on demand via `next/dynamic` on `Ctrl/Cmd+K` or search click. Fetches cached projects and articles from `GET /api/public/navigation-index`, runs fuzzy search (`filterCommandPaletteItems`), stores recent items in `localStorage`, and strictly excludes admin routes/actions.
- **Accessibility & Motion**: Full `<nav aria-label="Primary">`, `aria-current="location"`, roving keyboard navigation (`computeRovingIndex`) inside `MegaMenu` and `MoreMenu`, Escape focus restoration, focus traps inside modal/sheet overlays, skip-to-content link, and `prefers-reduced-motion` fade-only transitions.

### Admin Control
Managed in `/admin/settings` under the **Navigation** tab (`src/components/admin/system/settings-navigation-panel.tsx`), supporting drag-and-drop priority ordering, grouping, icon selection, visibility & dock switches, live desktop/mobile preview, and reset-to-default confirmation. Saving invalidates `cache:public:settings` and `cache:public:home` in Upstash Redis.
