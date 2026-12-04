# PawCalm — Non-Negotiable Product Rules

These rules are permanent and override any conflicting instruction in a single task.
If a request would violate one of them, STOP and ask the user before proceeding.
Reference docs: `AGENTS.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DB_SCHEMA.md`, `docs/STORE_COMPLIANCE.md`, `docs/REVIEW_LOG.md`, `docs/IDEAS_BACKLOG.md`, `TASK.md`.

## R1. Zero-Login & 3-Second Measurement (Local-First)
- MUST NOT show any sign-up, sign-in, paywall, or permission prompt between first launch and the first measurement.
- Onboarding MUST have exactly 3 inputs: pet name, species (`dog` | `cat`), alert threshold BPM (default `30`). Target: completed in ≤ 10 seconds. Everything else is optional and lives in Settings.
- All data MUST be persisted to on-device SQLite (`expo-sqlite` + `drizzle-orm`). The app MUST be 100% functional offline for free features.
- Authentication exists ONLY as an opt-in entry to Pro features (family sharing / cloud backup).
- The notification permission prompt MUST be deferred until the user creates their first medication reminder.

## R2. Eyes-Free Measurement UX
- Measurement screen AND its inline completion/result sheet MUST keep a pure dark night-vision palette regardless of OS theme (`#000000` backdrop, `#0D0D0D` result card surface, low-luminance tokens `theme.measure.*` only — max `#5A5A5A` for secondary, `#8A8A8A` for primary counter/result). No white flashes, no bright progress bars, no light-mode `formSheet` transitions.
- MUST call `useKeepAwake()` (from `expo-keep-awake`) only while the measurement screen is mounted.
- The ENTIRE screen (minus the bottom safe-area reset bar, top duration toggle, and a 16 dp left/right edge dead-zone to prevent palm false taps) MUST be the tap target. Multi-touch (`touches.length > 1`) MUST be ignored. No small "tap" buttons.
- Each accepted tap MUST trigger `Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)`.
- Taps within 300 ms of the last ACCEPTED tap MUST be ignored inside the synchronous state machine ref (leading-edge gate; no haptic for ignored taps; immune to React stale closures).
- Duration MUST be switchable among 15 s (×4), 30 s (×2), 60 s (×1). Changing duration while running resets the session.
- The timer starts on the first tap, and the first tap counts as 1 breath. If a tap arrives when `elapsed >= duration`, the session transitions immediately to `done` without counting an extra late breath.
- A one-tap Reset MUST sit in the bottom safe area. Reset discards the session; partial sessions are NEVER saved. Entering `inactive` or `background` while `running` resets the session, whereas `done` preserves the unsubmitted result in memory.
- Completion MUST be signaled by a silent haptic pattern only. The app MUST NOT play any sound anywhere in the measurement flow.
- Elapsed time MUST be computed from a monotonic clock (`performance.now()`), not by accumulating interval ticks.

## R3. Store Review & Legal Safety
- NO diagnostic or prescriptive language in UI, notifications, PDF, CSV headers, store listing, or code comments that may surface to users. Maintain a single source of truth in `src/i18n/forbiddenWords.ts` matching this list:
<!-- forbidden-list:start -->
  - Forbidden (ko): 폐수종, 심부전, 악화, 위험, 진단, 응급, 즉시 내원, 병원에 가야, 치료, 처방, 생명이 위태
  - Forbidden (en): pulmonary edema, heart failure, worsening, danger, dangerous, diagnosis, diagnose, emergency, go to the hospital immediately, treatment, prescribe, life-threatening
<!-- forbidden-list:end -->
  - Only neutral, threshold-referenced copy is allowed, paired with an accessible veterinary literature citation (e.g. ACVIM Consensus Guidelines) for Guideline 1.4.1 compliance:
    - ko: "설정한 기준치({{threshold}} BPM)를 초과했습니다. 10분 뒤 안정 상태에서 재측정하거나 담당 수의사 문의를 고려해 보세요."
    - en: "This is above your set threshold ({{threshold}} BPM). Consider re-measuring after 10 minutes of rest, or consulting your veterinarian."
- MUST NOT intercept or repurpose physical volume buttons (Apple Guideline 2.5.9). Not in MVP, not behind a flag.
- Any signed-in user MUST be able to delete their account and personal server data from Settings in one confirmed action, including Sign in with Apple token revocation (`appleid.apple.com/auth/revoke`, Guideline 5.1.1(v)) and ownership transfer of family-shared pets before cascade deletion (`docs/STORE_COMPLIANCE.md`).
- Memorial Mode ("무지개다리 모드"): when enabled for a pet, MUST immediately and permanently cancel ALL scheduled notifications for that pet, deactivate its medications, block new measurements/med logs, and keep all existing records as a read-only archive (still exportable to CSV/PDF).
- The paywall MUST NEVER appear on first launch or onboarding. It appears only when the user taps a Pro-gated feature.

## R4. Data Integrity
- Every syncable table (`pets`, `srr_records`, `medications`, `med_logs`) MUST use a client-generated UUIDv4 primary key (`Crypto.randomUUID()` from `expo-crypto`). Never auto-increment IDs.
- Every syncable table MUST have `created_at`, `updated_at`, `deleted_at` (soft delete) and `is_synced`.
- All timestamps MUST be stored as ISO-8601 UTC strings with milliseconds and `Z` suffix (e.g. `2026-12-03T11:04:00.000Z`).
- Every write MUST bump `updated_at` and set `is_synced = false`.
- MUST NOT hard-delete user records (only exception: unshared personal data during the server account deletion flow).
- DB migrations MUST be additive only (add tables/columns/indexes). No column drops or renames in shipped migrations. If migration fails at boot, provide a raw-SQLite emergency CSV export fallback so an app update never traps or loses local data.
- Upgrading from free (local) to Pro (cloud) MUST upload every local row with zero loss and zero duplication (idempotent LWW upsert by `id` + verify all local IDs exist on server).
- Stored enums/tags MUST be stable keys (e.g. `deep_sleep`), never localized display strings.

## R5. Windows + Expo Managed Workflow
- Stay on Expo Managed Workflow / CNG. MUST NOT commit `ios/` or `android/` directories. Native configuration only via `app.config.ts` and config plugins.
- Phases 1–3 MUST only use packages that run in Expo Go. Native-module packages (RevenueCat, native social sign-in, `expo-dev-client`) are introduced in Phase 4 together with EAS Development Builds.
- Install Expo packages with `npx expo install <pkg>` so versions match the SDK.
- Scripts in `package.json` MUST be cross-platform (no bash-only syntax; the owner develops on Windows/PowerShell).

## Phase Protocol
- Never generate the whole app at once. Work strictly Phase by Phase as listed in `TASK.md`.
- At the end of each Phase: update `TASK.md`, run all tests, report a summary + how to verify, then STOP and wait for explicit user approval before starting the next Phase.
