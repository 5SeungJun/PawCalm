# PawCalm — Engineering Rules

## TypeScript
- `tsconfig.json` MUST extend `expo/tsconfig.base` with `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitOverride": true`, `"noFallthroughCasesInSwitch": true`.
- `any` is forbidden. Use `unknown` + narrowing. `// @ts-ignore` is forbidden; `// @ts-expect-error` only with a reason comment.
- Use path alias `@/*` → `src/*`.
- Domain unions are literal types: `type Species = 'dog' | 'cat'`, `type DurationSec = 15 | 30 | 60`.

## i18n (ko + en from line one)
- ZERO hard-coded user-facing strings in components, notifications, PDF templates, CSV headers, or alerts. Always `t('namespace.key')` via `react-i18next`.
- Locale files: `src/i18n/locales/ko.json`, `src/i18n/locales/en.json`. Both MUST have identical key sets — enforced by a Jest test (`i18n.keys.test.ts`).
- Device locale via `expo-localization`; fallback `en`. Korean device → `ko`.
- Interpolation for numbers/units (`{{bpm}}`, `{{threshold}}`). Dates/times formatted with `Intl.DateTimeFormat` for the active locale.
- Any new user-facing copy MUST be checked against the single shared forbidden medical wording list (`src/i18n/forbiddenWords.ts`, matching `00-non-negotiables.md` R3) in BOTH languages.

## Architecture
- Feature-First structure (see `docs/ARCHITECTURE.md`). `app/` (expo-router) contains thin route files only; logic lives in `src/features/<feature>/`.
- Layering: UI → `useAppPrefsStore` / hooks → repository (`src/db/repositories`) → Drizzle/SQLite (and Supabase in Phase 4). UI MUST NOT import Drizzle directly.
- Pure, framework-free functions for anything testable: BPM calculation, measurement state machine (including 300 ms tap gate & timer math), daily bucket aggregation, CSV build/parse, SVG chart builder, sync merge.
- Pro gating ONLY through `useEntitlements()` / `entitlements.ts`. Never scatter `isPro` checks.

## Styling
- React Native `StyleSheet` only. No NativeWind/Tailwind/styled-components (avoids Metro/Babel config issues on Windows).
- All colors, spacing, radii, font sizes come from `src/theme/tokens.ts`. No hex literals in components.
- Minimum touch target 48×48 dp. Respect safe areas (`react-native-safe-area-context`).

## Testing
- `jest` (`jest-expo` preset) + `@testing-library/react-native`.
- Required unit tests: `calcBpm`, `measureMachine` (300 ms gate, immediate completion, `APP_INACTIVE`), `useMeasureSession` (stale-closure ref protection), daily bucket aggregation, CSV build/parse (BOM, quotes, newlines, external aliases, dedupe), SVG chart builder, i18n key parity + forbidden words, sync merge (Phase 4).
- A Phase is not done until `npx tsc --noEmit` and `npx jest` both pass.

## Dependencies
- Prefer Expo SDK packages. Add a third-party dependency only if it is pure JS (Phases 1–3) and justified in the Phase report.
- Secrets (Supabase anon key, RevenueCat keys) via `EXPO_PUBLIC_*` env vars / EAS secrets. Never commit `.env`.

## Git
- Conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Keep commits small, focused, and atomic (one logical change/module/task item per commit; avoid bundling unrelated files or an entire Phase into a single large commit).
- Always work on a feature branch (e.g. `docs/phase-0-design`, `feat/phase-1-core`), push to that branch, and open a Pull Request to `main`.
- Never push directly to `main` and never force-push `main`.
