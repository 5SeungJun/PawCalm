# PawCalm — 아키텍처 설계서 (ARCHITECTURE)

> 버전 0.1 · 2026-12-03 · 관련: [PRD](./PRD.md) · [DB_SCHEMA](./DB_SCHEMA.md) · [STORE_COMPLIANCE](./STORE_COMPLIANCE.md)

---

## 1. 설계 원칙

| 원칙 | 구현 방식 |
|---|---|
| Local-First | 모든 읽기·쓰기는 로컬 SQLite가 원천(Source of Truth). 클라우드는 Pro에서만 쓰는 **복제본** |
| 순수 함수 우선 | BPM, 탭 게이트, 타이머 계산, CSV, SVG, 병합 로직은 React/Expo에 의존하지 않는 순수 TS → Jest로 100% 테스트 |
| 얇은 라우트 | `app/` 파일은 화면 조립만 하고, 로직은 `src/features/*`에 둔다 |
| 단일 출처 렌더링 | 그래프 SVG 문자열 하나를 앱(`SvgXml`)과 PDF(HTML 인라인)가 같이 쓴다 |
| Expo Go 우선 | Phase 1~3은 JS 전용·Expo SDK 패키지만 쓴다. 네이티브 모듈은 Phase 4에 일괄 도입 |

---

## 2. 기술 스택 & 버전 정책

| 영역 | 선택 | Expo Go 지원 | 도입 Phase |
|---|---|---|---|
| 런타임 | Expo SDK **58**(RN 0.88, New Architecture, Hermes) | ✅ | 1 |
| 언어 | TypeScript strict | ✅ | 1 |
| 내비게이션 | `expo-router`(Stack + Tabs + modal / formSheet) | ✅ | 1 |
| 상태 | `zustand` | ✅(JS) | 1 |
| DB | `expo-sqlite` + `drizzle-orm` + `drizzle-kit`(dev) | ✅ | 1 |
| KV 설정 | `expo-sqlite/kv-store` | ✅ | 1 |
| i18n | `i18next`, `react-i18next`, `expo-localization` | ✅ | 1 |
| 햅틱/화면유지/UUID | `expo-haptics`, `expo-keep-awake`, `expo-crypto` | ✅ | 1 |
| 안전 영역 | `react-native-safe-area-context` | ✅ | 1 |
| 차트 | `react-native-svg`(`SvgXml`) + 자체 `buildTrendSvg` | ✅ | 2 |
| 파일/공유 | `expo-file-system`(`File`/`Paths` API), `expo-sharing`, `expo-document-picker` | ✅ | 2 |
| 날짜 피커 | `@react-native-community/datetimepicker` | ✅ | 2 |
| PDF | `expo-print` | ✅ | 3 |
| 알림 | `expo-notifications`(**로컬 알림만**) | ✅(로컬) | 3 |
| 클라우드 | `@supabase/supabase-js` | ✅(JS) | 4 |
| 소셜 로그인 | `expo-apple-authentication`, `@react-native-google-signin/google-signin` | ⚠️ Dev Build | 4 |
| 결제 | `react-native-purchases`(+ `react-native-purchases-ui`) | ⚠️ Dev Build | 4 |
| 빌드 | `expo-dev-client`, EAS Build/Submit | — | 4 |
| 테스트 | `jest`, `jest-expo`, `@testing-library/react-native` | — | 1 |

**버전 정책**
1. Phase 1 시작 시 `npx create-expo-app@latest`로 만들고, **스토어 Expo Go가 해당 SDK를 여는지 확인**한다. 아직 지원하지 않으면 `--template default@sdk-57`로 한 단계 낮춰 시작하고, Phase 4 전환 시 올린다.
2. Expo 패키지는 항상 `npx expo install`로 설치하고, `npx expo install --check`를 CI 체크리스트에 넣는다.
3. 2026-09 이후 Expo Go로 프로젝트를 실행하려면 **개발자 본인의 Expo 계정 로그인**이 필요하다(`npx expo login`). 앱 사용자의 Zero-Login과는 무관하다.

---

## 3. 폴더 구조 (Feature-First)

```text
PawCalm/
├─ app/                               # expo-router: 라우트 조립만
│  ├─ _layout.tsx                     # Providers: i18n, DB(migrations), SafeArea, Theme
│  ├─ index.tsx                       # 부트 분기 → onboarding | (tabs)
│  ├─ onboarding.tsx
│  ├─ (tabs)/
│  │  ├─ _layout.tsx                  # 하단 탭 4개
│  │  ├─ index.tsx                    # 홈
│  │  ├─ history.tsx                  # 기록 & 리포트
│  │  ├─ care.tsx                     # 투약 · 가족
│  │  └─ settings.tsx
│  ├─ measure.tsx                     # presentation: fullScreenModal
│  ├─ measure-result.tsx              # presentation: formSheet
│  ├─ record/[id].tsx                 # 기록 편집 / 수동 입력
│  └─ paywall.tsx                     # Phase 4 (그 전엔 안내 시트)
├─ src/
│  ├─ features/
│  │  ├─ onboarding/
│  │  ├─ home/                        # SummaryCard, TodayMeds, PetSwitcher
│  │  ├─ measure/
│  │  │  ├─ bpm.ts                    # calcBpm, multiplier
│  │  │  ├─ tapGate.ts                # 300ms leading-edge gate
│  │  │  ├─ measureMachine.ts         # 순수 reducer (상태 머신)
│  │  │  ├─ hapticPatterns.ts
│  │  │  ├─ useMeasureSession.ts      # reducer + clock + AppState + haptics 결합
│  │  │  └─ MeasureScreen.tsx
│  │  ├─ history/
│  │  │  ├─ chart/buildTrendSvg.ts    # 앱 · PDF 공용 (순수 함수)
│  │  │  ├─ chart/downsample.ts       # LTTB
│  │  │  ├─ csv/csvCodec.ts           # build/parse (BOM, RFC 4180)
│  │  │  └─ csv/csvImport.ts          # 검증 · 중복 제거 · upsert
│  │  ├─ report/
│  │  │  ├─ pdfTemplate.ts            # HTML 문자열 빌더 (순수)
│  │  │  └─ generatePdf.ts            # expo-print + expo-sharing
│  │  ├─ care/
│  │  │  ├─ notifications.ts          # schedule / cancel / reconcile
│  │  │  └─ medSlots.ts               # 오늘의 슬롯 계산 (순수)
│  │  ├─ pets/memorial.ts
│  │  ├─ paywall/entitlements.ts      # 단일 게이트 (Phase 4 전엔 스텁)
│  │  └─ sync/                        # Phase 4
│  │     ├─ supabase.ts
│  │     ├─ merge.ts                  # LWW (순수)
│  │     ├─ push.ts / pull.ts / realtime.ts
│  │     └─ migrateLocalToCloud.ts
│  ├─ db/
│  │  ├─ schema.ts                    # Drizzle 스키마 (DB_SCHEMA.md와 1:1)
│  │  ├─ client.ts                    # openDatabaseSync + drizzle()
│  │  ├─ migrations/                  # drizzle-kit 생성물 (번들 포함)
│  │  └─ repositories/                # petsRepo, srrRepo, medsRepo, ...
│  ├─ stores/                         # zustand: activePet, measurePrefs, session
│  ├─ i18n/{index.ts, locales/ko.json, locales/en.json}
│  ├─ theme/tokens.ts
│  └─ lib/{uuid.ts, time.ts, kv.ts}
├─ assets/qr/app-landing.svg          # 빌드 시 미리 생성한 정적 QR
├─ docs/
├─ drizzle.config.ts · babel.config.js · metro.config.js
├─ app.config.ts · eas.json(Phase 4) · tsconfig.json · jest.config.js
└─ TASK.md
```

---

## 4. 레이어 & 데이터 흐름

```mermaid
flowchart LR
  subgraph UI["UI (app/, features/*/Screen)"]
    S["Screens & Components"]
  end
  subgraph State["State"]
    Z["zustand stores"]
    H["hooks: useMeasureSession, useEntitlements"]
  end
  subgraph Domain["Pure Domain (Jest)"]
    D1["bpm / tapGate / measureMachine"]
    D2["buildTrendSvg / csvCodec / merge"]
  end
  subgraph Data["Data"]
    R["repositories"]
    DB[("SQLite via Drizzle")]
    KV[("kv-store")]
  end
  subgraph Cloud["Phase 4 (Pro)"]
    SB[("Supabase Postgres + RLS")]
    RT["Realtime"]
  end
  S --> Z --> R --> DB
  S --> H --> D1
  R --> D2
  Z --> KV
  R <-.->|"push/pull"| SB
  RT -.->|"변경 알림"| R
```

**앱 부트 시퀀스 (Zero-Login)**

```mermaid
sequenceDiagram
  participant OS
  participant Root as app/_layout
  participant DB as SQLite (useMigrations)
  participant KV as kv-store
  participant Nav as Router
  OS->>Root: 앱 실행
  Root->>DB: 번들된 마이그레이션 적용 (additive-only)
  Root->>KV: onboarding_completed 조회
  alt 미완료
    Root->>Nav: /onboarding (3필드)
  else 완료
    Root->>Nav: /(tabs) 홈
  end
  Note over Root,Nav: 인증 · 결제 · 권한 요청 없음 (R1)
```

- 쓰기는 모두 repository를 거친다: `id = randomUUID()`, `created_at/updated_at = nowIso()`, `is_synced = false`를 repository에서 일괄로 넣는다.
- 목록은 Drizzle `useLiveQuery`로 구독해 저장 즉시 홈·히스토리에 반영한다.

---

## 5. Eyes-Free 측정 엔진

### 5.1 상태 머신

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Running: TAP (count=1, startedAt=now)
  Running --> Running: TAP 300ms 경과 후만 count+1
  Running --> Idle: RESET / SET_DURATION / BACKGROUND
  Running --> Done: TICK elapsed >= durationSec
  Done --> Idle: RETRY
  Done --> [*]: SAVE (결과 시트에서)
```

### 5.2 순수 함수 (Jest 대상)

```ts
// src/features/measure/bpm.ts
export type DurationSec = 15 | 30 | 60;
export const multiplierOf = (d: DurationSec): number => 60 / d; // 4 | 2 | 1
export const calcBpm = (taps: number, d: DurationSec): number =>
  Math.round(taps * multiplierOf(d));
```

```ts
// src/features/measure/tapGate.ts — leading-edge gate
export function createTapGate(windowMs = 300) {
  let lastAccepted = -Infinity;
  return {
    /** true면 인정된 탭(카운트 + 햅틱), false면 무시 */
    accept(nowMs: number): boolean {
      if (nowMs - lastAccepted < windowMs) return false;
      lastAccepted = nowMs;
      return true;
    },
    reset() { lastAccepted = -Infinity; },
  };
}
```

```ts
// src/features/measure/measureMachine.ts (발췌)
type State =
  | { status: 'idle'; duration: DurationSec }
  | { status: 'running'; duration: DurationSec; count: number; startedAt: number; lastTapAt: number }
  | { status: 'done'; duration: DurationSec; count: number; bpm: number };
type Event =
  | { type: 'TAP'; now: number } | { type: 'TICK'; now: number }
  | { type: 'RESET' } | { type: 'SET_DURATION'; duration: DurationSec }
  | { type: 'BACKGROUND' } | { type: 'RETRY' };
export function reduce(s: State, e: Event): State { /* 표 5.3대로 구현 */ }
```

### 5.3 전이 규칙표

| 현재 | 이벤트 | 조건 | 다음 / 부수 효과 |
|---|---|---|---|
| idle | TAP | — | running(count=1, startedAt=now) · Light 햅틱 |
| running | TAP | `now - lastTapAt < 300` | 변화 없음 (햅틱 없음) |
| running | TAP | `≥ 300` 그리고 `now - startedAt < duration·1000` | count+1 · Light 햅틱 |
| running | TICK | `now - startedAt ≥ duration·1000` | done(bpm) · 완료 햅틱 패턴 |
| running | RESET / SET_DURATION / BACKGROUND | — | idle (저장 없음) |
| done | RETRY | — | idle |

- 시계: `performance.now()`(단조 증가). UI 갱신은 `requestAnimationFrame` 또는 100ms 간격 TICK이지만, **경과 시간은 항상 `now - startedAt`으로 계산**해 오차가 쌓이지 않는다.
- 게이트 판정은 reducer 안에서 하고(`lastTapAt`), 햅틱은 reducer 결과를 보고 hook이 실행한다(테스트 가능성 확보).
- `AppState`가 `background`로 바뀌면 `BACKGROUND` 이벤트를 보낸다(AC-M8).

### 5.4 하드웨어 연동

```ts
// useMeasureSession.ts (개요)
useKeepAwake();                         // 화면 마운트 동안만 (R2)
const onTap = () => {
  const next = reduce(state, { type: 'TAP', now: performance.now() });
  if (accepted(state, next)) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  setState(next);
};
// hapticPatterns.ts — 무음 완료 패턴
export async function playDonePattern() {
  for (let i = 0; i < 3; i++) {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    await sleep(150);
  }
}
```

- 탭 영역: 루트 `Pressable`의 `onPressIn`을 쓴다(`onPress`보다 지연이 적음). 상단 토글·하단 리셋은 별도 영역으로 두고 이벤트 전파를 막는다.
- iOS 저전력 모드나 시스템 햅틱 OFF면 햅틱이 울리지 않을 수 있다. 이때도 화면의 카운트 숫자로 확인할 수 있으므로 기능은 유지된다(설정 화면에 안내).
- 오디오 관련 API는 import하지 않는다(R2 무음).

### 5.5 측정 화면 토큰

```ts
// src/theme/tokens.ts (발췌)
export const tokens = {
  measure: {
    bg: '#000000',
    counter: '#8A8A8A',
    secondary: '#5A5A5A',
    progressTrack: '#1E1E1E',
    progressFill: '#4A4A4A',
    resetText: '#6A6A6A',
  },
  // app (다크 우선) / light 팔레트, spacing, radius, typography ...
} as const;
```

---

## 6. 차트 — 앱/PDF 공용 SVG 빌더

```ts
// src/features/history/chart/buildTrendSvg.ts
export interface TrendPoint { t: number /* epoch ms */; bpm: number }
export interface TrendMarker { t: number; label: string }   // medication_events
export interface TrendOptions {
  width: number; height: number;          // viewBox 고정 (예: 640 × 240)
  threshold: number;
  range: { from: number; to: number };
  theme: 'app-dark' | 'print';            // 색 팔레트만 바뀜
  locale: 'ko' | 'en';
  maxPoints?: number;                     // 기본 180 → LTTB 다운샘플
}
export function buildTrendSvg(points: TrendPoint[], markers: TrendMarker[], o: TrendOptions): string;
```

- **선명도:** 고정 viewBox + `vector-effect="non-scaling-stroke"` + LTTB 다운샘플링 → 90일·수백 건에서도 뭉개지지 않는다.
- **구성:** y축 눈금(10 단위, 최소 0~max(threshold+10, maxBpm+5)), 기준치 가로 점선(`stroke-dasharray="4 4"`), 약 변경 수직 마커(점선 + 상단 번호 배지 ①②… → 범례/PDF 주석과 번호 일치), 기준치 초과 점은 색 + 채움 다이아몬드(이중 인코딩).
- 같은 날 여러 측정은 개별 점으로 두고, 선은 일 평균으로 잇는 옵션을 둔다(기간 ≥ 30일일 때 기본 ON).
- 텍스트 라벨은 호출 쪽에서 i18n으로 넘긴다(빌더 안에는 문자열 하드코딩 없음).
- 앱: `<SvgXml xml={svg} width="100%" />` / PDF: 템플릿에 문자열 그대로 삽입. → AC-HI5.
- Jest: 스냅샷 + 구조 검증(기준선 y좌표, 마커 개수, 점 개수 ≤ maxPoints).

---

## 7. 수의사 PDF (1페이지)

```ts
// src/features/report/generatePdf.ts
const html = buildReportHtml({ pet, period, summary, svg, events, rows, t, locale, qrSvg });
const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 }); // A4 pt
await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
```

```html
<!-- pdfTemplate.ts 골격 -->
<style>
  @page { size: A4; margin: 12mm; }
  html, body { margin: 0; font-family: -apple-system, "Apple SD Gothic Neo", "Noto Sans CJK KR",
    "Noto Sans KR", "Malgun Gothic", "Roboto", sans-serif; font-size: 10pt; color: #111; }
  .page { height: 273mm; overflow: hidden; display: grid; grid-template-rows: auto auto 1fr auto; }
  table { width: 100%; border-collapse: collapse; } td, th { padding: 2px 4px; border-bottom: .5px solid #ccc; }
</style>
<div class="page">
  <header><!-- 이름 · 종 · 기준치 · 기간 · 평균/최저/최고/측정수/초과수 --></header>
  <section class="chart"><!-- ${svg} + 투약 변경 주석 ①② --></section>
  <section class="table"><!-- 최근 기록 최대 15행 --></section>
  <footer><!-- 의료 면책 문구 (STORE_COMPLIANCE §3) + ${qrSvg} 미니 QR + 생성일 --></footer>
</div>
```

- **1페이지 보장:** 페이지 높이 고정 + `overflow:hidden` + 표 행 수 상한(15) + 메모는 1줄로 말줄임. 테스트에서는 HTML 생성 결과의 행 수를 검증한다.
- **오프라인 한글:** 웹폰트를 쓰지 않고 OS 시스템 폰트 스택만 쓴다(iOS: Apple SD Gothic Neo, Android: Noto Sans CJK KR).
- **QR:** 앱 랜딩 URL은 고정이므로 `assets/qr/app-landing.svg`를 미리 만들어 인라인으로 넣는다(런타임 의존성 0).
- **무료 1회 체험:** 생성 성공 시 kv `pdf_free_used = true`. 이후에는 `entitlements.canExportPdf()`가 false면 Paywall로 보낸다.
- 모든 문구는 i18n, 금지 문구 검사 대상(R3).

---

## 8. 투약 알림 & 무지개다리 모드

- **스케줄링:** 복용 시각 1개 = 일일 반복 트리거 1개. iOS의 예약 알림 64개 상한을 넉넉히 지킨다(무료 2개, Pro 사용자도 현실적으로 수십 개).
```ts
await Notifications.scheduleNotificationAsync({
  identifier: `med:${medicationId}:${hhmm}`,           // 결정적 ID → 정확한 취소
  content: { title: t('notif.medTitle', { petName }), body: t('notif.medBody', { medName, dosage }),
             data: { petId, medicationId, slot: hhmm } },
  trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'medication' },
});
```
- **원천은 DB:** 앱 실행 시와 약 변경 시 `reconcileNotifications()`를 호출한다. DB의 활성 약(비무지개다리 펫)에서 기대 ID 집합을 만들고, 예약된 알림과 비교해 추가·삭제한다. 업데이트나 OS 재부팅 뒤에도 알림이 어긋나지 않는다.
- **권한:** 첫 알람 저장 시점에만 `requestPermissionsAsync()`를 호출한다(R1). 거부하면 앱 안 체크리스트는 그대로 쓸 수 있다고 안내한다.
- **Android:** 정확한 알람(`SCHEDULE_EXACT_ALARM`)은 요청하지 않는다. 일반 일일 트리거로 충분하다(Play 정책 리스크 회피).
- **무지개다리 모드(`setMemorial(petId)`):** 하나의 트랜잭션으로 처리한다.
  1. `pets.is_memorial = true`
  2. 해당 펫의 `medications.is_active = false`
  3. `medication_events`에 `stop` 기록
  4. 트랜잭션이 끝나면 `data.petId === petId`인 예약 알림을 **모두 취소** → 검증 `getAllScheduledNotificationsAsync()`에 해당 펫 0건(AC-C1)
  5. UI: 측정·투약 입력 차단, 기록은 읽기 전용, 차분한 추억 화면 테마.
  - 되돌리기는 없다(영구). 설정 화면에서 2단계로 확인한다. 기록 보존·내보내기는 계속 가능하다.

---

## 9. 상태 관리, 설정, 권한(Entitlements)

| 저장소 | 내용 |
|---|---|
| SQLite(Drizzle) | 동기화 대상 도메인 데이터 전부 |
| kv-store(`expo-sqlite/kv-store`) | `onboarding_completed`, `active_pet_id`, `display_name`, `default_duration`, `locale_override`, `pdf_free_used`, `sync_cursor:*`, `dev_pro_override`(dev 빌드만) |
| zustand | 화면 간 공유 런타임 상태(활성 펫, 측정 선호). kv에서 초기값을 읽고 변경 시 kv에 기록 |

```ts
// src/features/paywall/entitlements.ts — Pro 판정은 이곳에서만
export interface Entitlements {
  isPro: boolean;
  canAddPet(currentCount: number): boolean;        // free: < 1
  canAddReminderSlot(currentSlots: number): boolean; // free: < 2
  canExportPdf(pdfFreeUsed: boolean): boolean;     // free: !pdfFreeUsed
  canUseFamily(): boolean; canUseCloudBackup(): boolean;
}
// Phase 1~3: isPro = __DEV__ && kv.dev_pro_override === 'true'
// Phase 4  : isPro = RevenueCat customerInfo.entitlements.active['pro'] !== undefined
```

---

## 10. 동기화 & 계정 (Phase 4, Pro 전용)

### 10.1 원칙
- 로컬 SQLite가 계속 원천이다. 클라우드는 백업이자 가족 간 중계 역할만 한다.
- **Push:** `is_synced = false` 행을 FK 순서(pets → medications → medication_events → srr_records → med_logs)로 500건씩 묶어 RPC `sync_upsert(table, rows)`를 호출한다. 서버는 `ON CONFLICT (id) DO UPDATE ... WHERE excluded.updated_at > t.updated_at`(LWW)로 반영한다. 성공한 행은 `is_synced = true`.
- **Pull:** 테이블별 `server_seq > cursor`(서버 단조 증가 시퀀스, [DB_SCHEMA §8](./DB_SCHEMA.md#8-동기화-메타데이터)) → 로컬 `merge()` → cursor를 저장한다.
- **Realtime:** 그룹 채널의 `postgres_changes`를 받으면 해당 테이블 pull을 트리거한다(payload를 직접 신뢰하지 않고 pull로 일관성 확보).
- **병합 규칙(순수 함수, Jest):**
```ts
export function mergeRow<T extends SyncRow>(local: T | undefined, remote: T): 'keep-local' | 'take-remote' {
  if (!local) return 'take-remote';
  if (remote.updated_at > local.updated_at) return 'take-remote';
  if (remote.updated_at < local.updated_at) return 'keep-local';
  return remote.id > local.id ? 'take-remote' : 'keep-local'; // 동률이면 결정적으로 처리
}
```
  - `deleted_at`도 일반 필드처럼 LWW로 전파된다(tombstone).
  - `med_logs`는 같은 `(medication_id, scheduled_slot)`에 활성 행이 2개 이상이면 `taken_at`이 빠른 것을 유지하고 나머지는 soft delete한다. 결정적 규칙이라 모든 기기에서 결과가 같다.

### 10.2 로컬 → 클라우드 무손실 마이그레이션

```mermaid
sequenceDiagram
  participant U as 사용자
  participant App
  participant Auth as Supabase Auth
  participant DB as Supabase DB
  U->>App: Pro 구매 후 "클라우드 백업 켜기"
  App->>Auth: Apple / Google Sign-In
  Auth-->>App: session (user_id)
  App->>App: 로컬 모든 행 is_synced=false 확인 (변경 없음, id 유지)
  loop FK 순서, 500건 배치
    App->>DB: rpc sync_upsert(rows)  (owner_user_id = auth.uid())
    DB-->>App: ok (ON CONFLICT id → LWW)
    App->>App: 해당 행 is_synced=true
  end
  App->>DB: 행 수 검증 (로컬 활성+삭제 행 == 서버 행)
  App-->>U: "N건 백업 완료"
```

- **멱등성:** 중간에 끊겨도 다시 실행하면 된다. UUID PK + upsert라서 중복이 생길 수 없다(R4).
- **가족 그룹 합류 시:** 내 펫을 그룹에 포함할지 사용자가 선택한다(`pets.group_id` 설정 → 변경으로 push).

### 10.3 계정 삭제
- 설정 → [계정 및 서버 데이터 삭제] → 확인 1회 → Edge Function `delete-account`(service role)를 호출한다.
  1. 소유 데이터 hard delete
  2. 소유한 케어 그룹은 다른 멤버에게 위임하거나 삭제(멤버 0명이면 삭제)
  3. `care_members`에서 제거
  4. `auth.admin.deleteUser`
  5. RevenueCat 고객 정보 삭제 요청
- 클라이언트: 로그아웃 → 로컬 `is_synced`를 false로 초기화. 기기 데이터 처리는 [STORE_COMPLIANCE §7](./STORE_COMPLIANCE.md#7-계정-삭제-명세)을 따른다.

---

## 11. 빌드 전략: Expo Go → EAS Development Build

| Phase | 실행 환경 | 이유 |
|---|---|---|
| 1~3 | **Expo Go**(Android 실기기/에뮬레이터, iPhone 실기기) | 모든 의존성이 Expo Go 내장 모듈 |
| 4 | **EAS Development Build**(`expo-dev-client`) | RevenueCat, 네이티브 Google Sign-In |
| 출시 | EAS Build(production) + EAS Submit | Mac 없이 iOS 빌드 및 업로드 |

```json
// eas.json (Phase 4에서 추가)
{
  "cli": { "appVersionSource": "remote" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal" },
    "preview": { "distribution": "internal", "channel": "preview" },
    "production": { "autoIncrement": true, "channel": "production" }
  },
  "submit": { "production": {} }
}
```

- `ios/`, `android/`는 `.gitignore`에 넣는다(CNG). 네이티브 설정은 `app.config.ts`의 plugins로만 한다.
- Drizzle 마이그레이션 번들: `babel-plugin-inline-import`(`.sql`) + `metro.config.js`의 `resolver.sourceExts`에 `sql`을 추가한다. 순수 JS라서 Expo Go에서 동작한다.

---

## 12. Windows 개발 가이드

| 항목 | 방법 |
|---|---|
| 필수 설치 | Node.js 22 LTS, Git for Windows(`core.autocrlf=false`, `.gitattributes`가 LF 강제), VS Code/Antigravity |
| 시작 | PowerShell: `npm install` → `npx expo login` → `npx expo start` → 폰 Expo Go에서 QR 스캔 |
| 같은 Wi-Fi가 아닐 때 | `npx expo start --tunnel` |
| Android 에뮬레이터 | Android Studio AVD(선택) — `a` 키로 실행 |
| iOS | Mac 불필요. Phase 1~3은 iPhone의 Expo Go, Phase 4는 `eas build -p ios --profile development` + 기기 등록(`eas device:create`). Apple Developer Program($99/년) 필요 |
| 경로 길이 | 저장소를 `C:\dev\PawCalm`처럼 짧은 경로에 둔다. 필요하면 `git config --system core.longpaths true` |
| 스크립트 | `package.json` 스크립트는 크로스플랫폼으로 작성(`rm -rf` 대신 `rimraf` 등) |
| 캐시 문제 | `npx expo start -c` |

---

## 13. 테스트 전략

| 대상 | 종류 | 핵심 케이스 | Phase |
|---|---|---|---|
| `calcBpm` | unit | 15s×4, 30s×2, 60s×1, 0탭, 반올림 | 1 |
| `createTapGate` | unit | 299ms 거부, 300ms 허용, 첫 탭 허용, reset | 1 |
| `measureMachine` | unit | 첫 탭 시작, 시간 종료 → done, 리셋/모드 변경/백그라운드 → idle, 종료 후 탭 무시 | 1 |
| i18n 키 동등성 | unit | ko/en 키 집합 일치, 빈 문자열 없음 | 1 |
| 금지 문구 | unit | `ko.json`/`en.json` 전체 값에 금지 목록 표현 0건 | 1 |
| repositories | unit(in-memory) | UUID 생성, updated_at 갱신, soft delete 필터 | 1 |
| `buildTrendSvg`/LTTB | unit + snapshot | 기준선, 마커, 다운샘플 상한 | 2 |
| `csvCodec`/import | unit | BOM, 쉼표·따옴표·개행 이스케이프, 왕복 동일성, 중복 skip | 2 |
| `pdfTemplate` | unit | 15행 상한, 면책 문구 포함, 금지 문구 0건 | 3 |
| `reconcileNotifications` | unit(mock) | 추가/삭제 diff, 무지개다리 펫 0건 | 3 |
| `mergeRow`/med_logs 중복 | unit | LWW, 동률 처리, tombstone, 슬롯 중복 정리 | 4 |
| 마이그레이션 멱등성 | integration(mock supabase) | 2회 실행 시 서버 행 수 동일 | 4 |

명령: `npx tsc --noEmit && npx jest`(Phase 완료 조건).

---

## 14. 국제화(i18n)

- 네임스페이스는 단일 JSON에 점 표기 키를 쓴다(`measure.tapHint`, `result.aboveThreshold`, `pdf.disclaimer` …).
- `expo-localization`의 `getLocales()[0].languageCode`가 `ko`면 ko, 아니면 en. 설정에서 수동으로 바꿀 수 있다(kv `locale_override`).
- 복수형: i18next `_one`/`_other`(en). ko는 단일 형태.
- 날짜·시간: `Intl.DateTimeFormat(locale, {...})`. 저장은 UTC, 표시는 기기 시간대.
- 스토어 메타데이터(앱 이름·설명·스크린샷)도 ko/en 두 벌로 준비한다(STORE_COMPLIANCE §11).
