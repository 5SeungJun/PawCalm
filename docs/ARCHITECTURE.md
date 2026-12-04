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
| 런타임 | 스토어 Expo Go가 공식 지원하는 최신 안정 Expo SDK (New Architecture, Hermes) | ✅ | 1 |
| 언어 | TypeScript strict | ✅ | 1 |
| 내비게이션 | `expo-router`(Stack + Tabs + fullScreenModal) | ✅ | 1 |
| 상태 / 설정 | `zustand`(`persist` + `expo-sqlite/kv-store` 어댑터 단일 스토어) | ✅(JS) | 1 |
| DB | `expo-sqlite` + `drizzle-orm` + `drizzle-kit`(dev) | ✅ | 1 |
| i18n | `i18next`, `react-i18next`, `expo-localization` | ✅ | 1 |
| 햅틱/화면유지/UUID | `expo-haptics`, `expo-keep-awake`, `expo-crypto` | ✅ | 1 |
| 안전 영역 | `react-native-safe-area-context` | ✅ | 1 |
| 차트 | `react-native-svg`(`SvgXml`) + 자체 `buildTrendSvg` | ✅ | 2 |
| 파일/공유 | `expo-file-system`(`File`/`Paths` API), `expo-sharing`, `expo-document-picker` | ✅ | 2 |
| 날짜 피커 | `@react-native-community/datetimepicker` | ✅ | 2 |
| PDF | `expo-print` | ✅ | 3 |
| 알림 | `expo-notifications`(**로컬 알림만**, Android Expo Go 가드 포함) | ⚠️ 로컬(주석 참고) | 3 |
| 클라우드 | `@supabase/supabase-js` | ✅(JS) | 4 |
| 소셜 로그인 | `expo-apple-authentication`, `@react-native-google-signin/google-signin` | ⚠️ Dev Build | 4 |
| 결제 | `react-native-purchases`(+ `react-native-purchases-ui`) | ⚠️ Dev Build | 4 |
| 빌드 | `expo-dev-client`, EAS Build/Submit | — | 4 |
| 테스트 | `jest`, `jest-expo`, `@testing-library/react-native` | — | 1 |

**버전 정책 및 Expo Go 주의사항**
1. Phase 1 시작 시 앱스토어/플레이스토어에 배포된 **실제 Expo Go 앱이 지원하는 최신 안정 SDK 버전**을 먼저 확인해 고정한다(미지원 선행 SDK일 경우 Expo Go 지원 SDK 템플릿으로 생성).
2. Expo 패키지는 항상 `npx expo install`로 설치하고, `npx expo install --check`를 Phase 검증에 넣는다.
3. Expo Go 실행에는 **개발자 본인의 Expo 계정 로그인**(`npx expo login`)이 필요하다(앱 사용자의 Zero-Login과는 무관).
4. **`expo-notifications` Android Expo Go 제약 대응:** 최신 Expo SDK(53+)의 Android Expo Go에서는 알림 모듈 일부가 제한되거나 경고를 발생시킬 수 있다. `notifications.ts`에서 실행 환경(`Constants.executionEnvironment === 'storeClient'` && Android) 가드를 두어 Expo Go 구동 시 앱 크래시가 절대 발생하지 않게 하고, 순수 스케줄/reconcile 로직은 Jest + iOS Expo Go로 Phase 3에서 검증한 뒤 Android 실기기 알림 채널 최종 확인은 Phase 4 EAS Development Build에서 수행한다.

---

## 3. 폴더 구조 (Feature-First)

```text
PawCalm/
├─ app/                               # expo-router: 라우트 조립만
│  ├─ _layout.tsx                     # Providers: i18n, DB(migrations + raw CSV fallback), SafeArea, Theme
│  ├─ index.tsx                       # 부트 분기 → onboarding | (tabs)
│  ├─ onboarding.tsx
│  ├─ (tabs)/
│  │  ├─ _layout.tsx                  # 하단 탭 4개
│  │  ├─ index.tsx                    # 홈
│  │  ├─ history.tsx                  # 기록 & 리포트
│  │  ├─ care.tsx                     # 투약 · 가족
│  │  └─ settings.tsx
│  ├─ measure.tsx                     # presentation: fullScreenModal (측정 + 완료 다크 시트 통합)
│  ├─ record/[id].tsx                 # 기록 편집 / 수동 입력
│  └─ paywall.tsx                     # Phase 4 (그 전엔 안내 시트)
├─ src/
│  ├─ features/
│  │  ├─ onboarding/
│  │  ├─ home/                        # SummaryCard, TodayMeds, PetSwitcher
│  │  ├─ measure/
│  │  │  ├─ bpm.ts                    # calcBpm, multiplier
│  │  │  ├─ measureMachine.ts         # 순수 reducer (300ms 게이트 + 타이머 경계 통합)
│  │  │  ├─ hapticPatterns.ts
│  │  │  ├─ useMeasureSession.ts      # 동기 useRef + reducer + clock + AppState + haptics
│  │  │  ├─ MeasureScreen.tsx
│  │  │  └─ MeasureResultSheet.tsx    # 인라인 저휘도 다크 완료 카드 (#0D0D0D)
│  │  ├─ history/
│  │  │  ├─ chart/buildTrendSvg.ts    # 앱 · PDF 공용 (순수 함수)
│  │  │  ├─ chart/aggregateBuckets.ts # 90일/전체 일 단위 버킷 집계 (평균 선 + 최고치 보존)
│  │  │  ├─ csv/csvCodec.ts           # build/parse (BOM, RFC 4180)
│  │  │  └─ csv/csvImport.ts          # 외부 엑셀 별칭 매핑 · 검증 · 중복 제거 · upsert
│  │  ├─ report/
│  │  │  ├─ pdfTemplate.ts            # HTML 문자열 빌더 (순수, 면책 비절단 보장)
│  │  │  └─ generatePdf.ts            # expo-print + expo-sharing
│  │  ├─ care/
│  │  │  ├─ notifications.ts          # schedule / cancel / reconcile (+ Expo Go 가드)
│  │  │  └─ medSlots.ts               # 오늘의 슬롯 계산 (순수)
│  │  ├─ pets/memorial.ts
│  │  ├─ paywall/entitlements.ts      # 단일 게이트 (Phase 4 전엔 스텁)
│  │  └─ sync/                        # Phase 4
│  │     ├─ supabase.ts
│  │     ├─ merge.ts                  # LWW (순수)
│  │     ├─ push.ts / pull.ts / realtime.ts
│  │     └─ migrateLocalToCloud.ts
│  ├─ db/
│  │  ├─ schema.ts                    # Drizzle 스키마 4개 테이블 (DB_SCHEMA.md와 1:1)
│  │  ├─ client.ts                    # openDatabaseSync + drizzle() + fallbackExportCsv()
│  │  ├─ migrations/                  # drizzle-kit 생성물 (번들 포함)
│  │  └─ repositories/                # petsRepo.ts, srrRepo.ts, medsRepo.ts (+ 공통 audit 헬퍼)
│  ├─ stores/useAppPrefsStore.ts      # 단일 zustand persist 스토어 (kv-store 연결)
│  ├─ i18n/{index.ts, forbiddenWords.ts, locales/ko.json, locales/en.json}
│  ├─ theme/tokens.ts
│  └─ lib/{uuid.ts, time.ts}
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
    Z["useAppPrefsStore (zustand persist)"]
    H["hooks: useMeasureSession, useEntitlements"]
  end
  subgraph Domain["Pure Domain (Jest)"]
    D1["bpm / measureMachine"]
    D2["buildTrendSvg / aggregateBuckets / csvCodec / merge"]
  end
  subgraph Data["Data"]
    R["repositories (pets / srr / meds)"]
    DB[("SQLite via Drizzle")]
    KV[("kv-store")]
  end
  subgraph Cloud["Phase 4 (Pro)"]
    SB[("Supabase Postgres + RLS")]
    RT["Realtime"]
  end
  S --> Z --> KV
  S --> R --> DB
  S --> H --> D1
  R --> D2
  R <-.->|"push -> pull"| SB
  RT -.->|"변경 알림"| R
```

**앱 부트 시퀀스 (Zero-Login)**

```mermaid
sequenceDiagram
  participant OS
  participant Root as app/_layout
  participant DB as SQLite (useMigrations)
  participant Store as useAppPrefsStore (kv-store)
  participant Nav as Router
  OS->>Root: 앱 실행 (루트 배경 #000000 고정)
  Root->>DB: 번들된 마이그레이션 적용 (additive-only)
  alt 마이그레이션 실패
    Root->>Nav: 비상 복구 화면 + Raw SQLite CSV 내보내기
  else 성공
    Root->>Store: onboardingCompleted 조회
    alt 미완료
      Root->>Nav: /onboarding (3필드)
    else 완료
      Root->>Nav: /(tabs) 홈
    end
  end
  Note over Root,Nav: 인증 · 결제 · 권한 요청 없음 (R1)
```

- 쓰기는 모두 repository를 거친다: `id = randomUUID()`, `created_at/updated_at = nowIso()`, `is_synced = false`를 공통 헬퍼에서 일괄 주입한다.
- 목록은 Drizzle `useLiveQuery`로 구독해 저장 즉시 홈·히스토리에 반영한다.

---

## 5. Eyes-Free 측정 엔진

### 5.1 상태 머신 (단일 라우트 내 측정 + 완료 시트 통합)

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Running: TAP (count=1, startedAt=now, lastTapAt=now)
  Running --> Running: TAP (elapsed < duration && sinceLast >= 300ms -> count+1)
  Running --> Idle: RESET / SET_DURATION / APP_INACTIVE
  Running --> Done: TICK or TAP (elapsed >= duration)
  Done --> Done: APP_INACTIVE (결과 보존)
  Done --> Idle: RETRY / RETRY_30S (duration=30)
  Done --> [*]: SAVE (인라인 다크 시트에서 원탭 저장 후 닫기)
```

### 5.2 순수 함수 (Jest 대상, 게이트 단일화)

별도 `tapGate.ts`를 두지 않고 `measureMachine.ts`의 `lastTapAt` 비교 하나로 300ms leading-edge 게이트를 단일화한다.

```ts
// src/features/measure/bpm.ts
export type DurationSec = 15 | 30 | 60;
export const multiplierOf = (d: DurationSec): number => 60 / d; // 4 | 2 | 1
export const calcBpm = (taps: number, d: DurationSec): number =>
  Math.round(taps * multiplierOf(d));
```

```ts
// src/features/measure/measureMachine.ts
export const TAP_GATE_MS = 300;

export type State =
  | { status: 'idle'; duration: DurationSec }
  | { status: 'running'; duration: DurationSec; count: number; startedAt: number; lastTapAt: number }
  | { status: 'done'; duration: DurationSec; count: number; bpm: number };

export type Event =
  | { type: 'TAP'; now: number }
  | { type: 'TICK'; now: number }
  | { type: 'RESET' }
  | { type: 'SET_DURATION'; duration: DurationSec }
  | { type: 'APP_INACTIVE' }
  | { type: 'RETRY' }
  | { type: 'RETRY_30S' };

export interface TransitionResult {
  state: State;
  effect: 'none' | 'tap-haptic' | 'done-haptic';
}

export function transition(s: State, e: Event): TransitionResult { /* 표 5.3대로 구현 */ }
```

### 5.3 전이 규칙표

| 현재 | 이벤트 | 조건 | 다음 상태 / 반환 `effect` |
|---|---|---|---|
| `idle` | `TAP` | — | `running(count=1, startedAt=now, lastTapAt=now)` · `'tap-haptic'` |
| `running` | `TAP` | `now - startedAt >= duration * 1000` | `done(bpm = calcBpm(count, duration))` · `'done-haptic'` (초과 시각 지연 탭 카운트 제외 + 즉시 종료) |
| `running` | `TAP` | `now - lastTapAt < 300` | 변화 없음 · `'none'` (햅틱 없음) |
| `running` | `TAP` | `now - lastTapAt >= 300` 및 `elapsed < duration * 1000` | `running(count+1, lastTapAt=now)` · `'tap-haptic'` |
| `running` | `TICK` | `now - startedAt >= duration * 1000` | `done(bpm = calcBpm(count, duration))` · `'done-haptic'` |
| `running` | `RESET` / `SET_DURATION` / `APP_INACTIVE` | — | `idle` · `'none'` (저장 없음) |
| `done` | `APP_INACTIVE` | — | `done` 유지 · `'none'` (메모 작성 중 전화·잠금 시 측정값 유실 방지) |
| `done` | `RETRY` | — | `idle(duration 유지)` · `'none'` |
| `done` | `RETRY_30S` | — | `idle(duration: 30)` · `'none'` (15초 기준치 초과 시 원탭 재측정용) |

- 시계: `performance.now()`(단조 증가). UI 갱신은 `requestAnimationFrame` 또는 100ms 간격 `TICK`이지만, **경과 시간은 항상 `now - startedAt`으로 계산**해 오차가 쌓이지 않는다.
- **`AppState` 처리:** iOS 전화 수신·배터리 알림·제어센터 등 `inactive` 상태에서 시계만 흘러 BPM이 낮게 왜곡되는 것을 막기 위해, `AppState`가 `active`가 아닌 상태(`inactive` | `background`)로 바뀌면 `APP_INACTIVE`를 보낸다(`running`이면 리셋, `done`이면 결과 보존).

### 5.4 하드웨어 연동 & Stale Closure 방지

React 리렌더 전에 10~30ms 간격으로 연속 터치가 들어와도 300ms 게이트가 절대 뚫리지 않도록, **`stateRef`를 동기적으로 먼저 갱신**한 뒤 `setState`에 반영한다.

```ts
// useMeasureSession.ts (핵심 패턴)
useKeepAwake(); // 화면 마운트 동안만 (R2)
const stateRef = useRef<State>({ status: 'idle', duration: initialDuration });
const [state, setState] = useState<State>(stateRef.current);

const dispatchSync = useCallback((event: Event) => {
  const { state: next, effect } = transition(stateRef.current, event);
  if (next === stateRef.current && effect === 'none') return;
  stateRef.current = next;
  setState(next);
  if (effect === 'tap-haptic') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  if (effect === 'done-haptic') void playDonePattern();
}, []);

const onTouchStart = useCallback((e: GestureResponderEvent) => {
  if (e.nativeEvent.touches.length > 1) return; // 멀티터치(파지 오작동) 무시
  dispatchSync({ type: 'TAP', now: performance.now() });
}, [dispatchSync]);
```

- **오터치 방지 레이아웃:** 탭 수신 영역은 화면 좌우에 **16dp Edge Dead-Zone 패딩**을 두어 한 손으로 폰 옆면을 쥐었을 때 손바닥 살(Palm)이 닿는 터치를 무시한다. 상단 15/30/60초 토글과 하단 리셋 바는 분리 배치해 이벤트 전파를 차단한다.
- **`idle` 호흡 카운팅 힌트:** `status === 'idle'`일 때 초저휘도 문구(`measure.breathHint` — 들숨·날숨 합쳐 가슴이 한 번 오르내릴 때 1회 탭)를 표시해 초보 보호자의 2배 카운팅 실수를 예방한다.
- **인라인 결과 시트(`MeasureResultSheet.tsx`):** `status === 'done'`이 되면 라우트 전환 없이 같은 `#000000` 모달 위에 `#0D0D0D` 다크 시트가 올라오므로, OS가 라이트 모드여도 눈부심(Flashbang)이 전혀 없다.
- 오디오 관련 API는 import하지 않는다(R2 무음).

### 5.5 측정 화면 & 인라인 결과 시트 토큰

```ts
// src/theme/tokens.ts (발췌 — OS 테마 무관 고정)
export const tokens = {
  measure: {
    bg: '#000000',
    sheetBg: '#0D0D0D',
    sheetBorder: '#222222',
    counter: '#8A8A8A',
    secondary: '#5A5A5A',
    hint: '#4A4A4A',
    progressTrack: '#1E1E1E',
    progressFill: '#4A4A4A',
    resetText: '#6A6A6A',
    ctaBg: '#1F2937',
    ctaText: '#9CA3AF',
  },
  // app (다크 우선) / light 팔레트, spacing, radius, typography ...
} as const;
```

- 모달 오픈/종료 시 흰색 플래시를 막기 위해 `app.config.ts`의 루트 `backgroundColor`를 `#000000`(또는 다크 배경 토큰)으로 고정한다.

---

## 6. 차트 — 앱/PDF 공용 SVG 빌더 & 일 버킷 집계

고주파 센서용 다운샘플링 알고리즘은 기준치 초과 스파이크를 누락할 소지가 있어 쓰지 않는다. 대신 기간 길이에 따라 **원본 표시 vs 일 단위 버킷 집계(`aggregateBuckets.ts`)**를 적용한다.

```ts
// src/features/history/chart/buildTrendSvg.ts
export interface TrendPoint { t: number /* epoch ms */; bpm: number }
export interface TrendMarker { t: number; label: string } // medications.change_history + med_change 태그
export interface TrendOptions {
  width: number; height: number;          // viewBox 고정 (예: 640 × 240)
  threshold: number;
  range: { from: number; to: number };
  bucketMode: 'raw' | 'daily';            // 7일·30일 = 'raw', 90일·전체 = 'daily'
  theme: 'app-dark' | 'print';            // 색 팔레트만 바뀜
  locale: 'ko' | 'en';
}
export function buildTrendSvg(points: TrendPoint[], markers: TrendMarker[], o: TrendOptions): string;
```

- **집계 규칙(`aggregateBuckets.ts`, 약 20줄):**
  - `7일 / 30일` (`raw`): 모든 측정 점을 그대로 찍고 시간순으로 잇는다.
  - `90일 / 전체` (`daily`): 로컬 달력 일자(`YYYY-MM-DD`)별로 그룹핑해 **추세선은 일 평균(`avgBpm`)**으로 잇고, 해당 날짜에 기준치 초과 기록이 있으면 **일 최고치(`maxBpm`) 초과 마커(다이아몬드)를 반드시 함께 찍어** 수의사가 이상 피크를 절대 놓치지 않게 한다.
- **선명도:** 고정 viewBox + `vector-effect="non-scaling-stroke"` → 앱 화면과 PDF 인쇄물 모두 픽셀 깨짐이 없다.
- **마커 데이터 원천:** 별도 이벤트 테이블 없이 ① `medications.change_history` JSON 스냅샷과 ② `srr_records` 중 `context_tags`에 `'med_change'`가 포함된 행을 시각순 병합해 상단 번호 배지(①②…)로 표시한다.
- 앱: `<SvgXml xml={svg} width="100%" />` / PDF: 템플릿에 문자열 그대로 삽입 → AC-HI5.

---

## 7. 수의사 PDF (1페이지 · 면책 비절단 보장)

```ts
// src/features/report/generatePdf.ts
const html = buildReportHtml({ pet, period, summary, svg, events, rows, t, locale, qrSvg });
const { uri } = await Print.printToFileAsync({ html }); // 크기는 CSS @page A4 단일 기준 사용
await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
```

```html
<!-- pdfTemplate.ts 골격 -->
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; font-family: -apple-system, "Apple SD Gothic Neo",
    "Noto Sans CJK KR", "Noto Sans KR", "Malgun Gothic", "Roboto", sans-serif;
    font-size: 9.5pt; line-height: 1.35; color: #111; }
  .page { display: flex; flex-direction: column; gap: 8px; page-break-inside: avoid; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  td, th { padding: 2px 4px; border-bottom: 0.5px solid #ccc; white-space: nowrap;
           overflow: hidden; text-overflow: ellipsis; }
  footer { margin-top: auto; padding-top: 6px; border-top: 0.5px solid #ddd; font-size: 8pt; }
</style>
<div class="page">
  <header><!-- 이름 · 종 · 기준치 · 기간 · 평균/최저/최고/측정수/초과수 --></header>
  <section class="chart"><!-- ${svg} + 투약 변경 주석 최대 4줄 요약 --></section>
  <section class="table"><!-- 최근 기록 최대 12행 (투약 주석이 없으면 15행) --></section>
  <footer><!-- 의료 면책 문구 + ACVIM 참고 기준 출처 + ${qrSvg} 미니 QR + 생성일 --></footer>
</div>
```

- **면책 비절단 & 1페이지 보장:** `Print.printToFileAsync`의 고정 pt 인자와 `.page { height: 273mm; overflow: hidden; }`를 중복 지정하면 iOS WKWebView / Android WebView 간 DPI 환산 차이로 하단 `<footer>` 면책 문구가 잘리거나 빈 2페이지가 생성된다. 루트 컨테이너에 `overflow: hidden`을 쓰지 않고, `@page { size: A4 portrait; margin: 12mm; }` 단일 기준 + 셀 단위 `white-space: nowrap; text-overflow: ellipsis` + 주석 줄 수에 따른 표 행 수 상한(12~15행) 조절로 iOS·Android 모두 1페이지 안에 `<footer>`까지 100% 온전히 들어오게 한다.
- **오프라인 한글:** 웹폰트를 쓰지 않고 OS 시스템 폰트 스택만 쓴다.
- **QR:** `assets/qr/app-landing.svg` 정적 파일을 인라인 삽입한다(런타임 의존성 0).
- **무료 1회 체험:** 생성 성공 시 `useAppPrefsStore`의 `pdfFreeUsed = true`로 저장한다.

---

## 8. 투약 알림 & 무지개다리 모드

- **스케줄링:** 복용 시각 1개 = 일일 반복 트리거 1개(결정적 identifier `med:${medicationId}:${hhmm}`).
- **원천은 DB:** 앱 실행 시와 약 변경 시 `reconcileNotifications()`를 호출해 활성 약(비무지개다리 펫)과 예약 알림 목록의 diff를 맞춘다(Android Expo Go 실행 시에는 §2-4 가드에 따라 안전하게 no-op + 개발 안내 배너 처리).
- **권한:** 첫 알람 저장 시점에만 `requestPermissionsAsync()`를 호출한다(R1).
- **Android:** `SCHEDULE_EXACT_ALARM`은 요청하지 않는다.
- **무지개다리 모드(`setMemorial(petId)`):** 하나의 트랜잭션으로 처리한다.
  1. `pets.is_memorial = true`, `pets.memorial_at = nowIso()`
  2. 해당 펫의 활성 약을 순회하며 `is_active = false` 및 `change_history` 배열에 `{ at: nowIso(), type: 'stop', label }` 추가
  3. 트랜잭션 완료 직후 `data.petId === petId`인 예약 알림 **전부 취소** → `getAllScheduledNotificationsAsync()` 검증 0건(AC-C1)
  4. UI: 측정·투약 입력 차단, 읽기 전용 아카이브(CSV·PDF 내보내기 허용), 무료 1마리 제한 카운트에서 제외.

---

## 9. 상태 관리, 설정, 권한(Entitlements)

다중 스토어와 수동 KV 동기화 코드를 없애고 `zustand/middleware`의 `persist` + `expo-sqlite/kv-store` 어댑터를 결합한 **단일 `useAppPrefsStore`**로 관리한다.

| 구분 | 저장소 | 항목 |
|---|---|---|
| 도메인 데이터 | SQLite(Drizzle) + `useLiveQuery` | `pets`, `srr_records`, `medications`, `med_logs` |
| 기기 설정 | `useAppPrefsStore` (`kv-store` 영속화) | `onboardingCompleted`, `activePetId`, `displayName`, `defaultDuration`, `localeOverride`, `pdfFreeUsed`, `pulledAtByPet` (Phase 4), `devProOverride` (`__DEV__` 전용) |

```ts
// src/features/paywall/entitlements.ts — Pro 판정은 이곳에서만
export interface Entitlements {
  isPro: boolean;
  canAddPet(activeNonMemorialCount: number): boolean; // free: < 1
  canAddReminderSlot(currentSlots: number): boolean;  // free: < 2
  canExportPdf(pdfFreeUsed: boolean): boolean;        // free: !pdfFreeUsed
  canUseFamily(): boolean;
  canUseCloudBackup(): boolean;
}
```

---

## 10. 동기화 & 계정 (Phase 4, Pro 전용 — 경량 LWW)

1년 치 가족 데이터가 수백~천여 행(< 200KB)인 도메인 특성에 맞춰 전역 시퀀스(`server_seq`)와 다중 트리거/커스텀 RPC를 제거하고 **`server_updated_at` + 펫 단위 초기 전체 Pull**로 단순화해 그룹 합류 시 과거 데이터 누락을 원천 차단한다.

### 10.1 Push → Pull 흐름
1. **Push (`is_synced = false` 행):** FK 순서(`pets` → `medications` → `srr_records` → `med_logs`)로 묶어 LWW upsert RPC를 호출한다(`pets`는 서버에서 `owner_user_id = coalesce(existing.owner_user_id, auth.uid())` 자동 채움). 호출 성공 시 `is_synced = true`로 표시한다.
2. **즉시 Pull 강제:** Push 직후 반드시 Pull을 이어서 실행한다. 만약 오프라인 수정분이 서버의 더 최신 행에 밀려 LWW에서 기각되었더라도, 직후 Pull이 서버의 최신 행을 내려받아 로컬 SQLite를 일치시킨다.
3. **Pull 커서 & 신규 공유 펫 전체 동기화:**
   - 먼저 접근 가능한 `pets`(내 소유 + 내가 속한 `care_groups`의 펫)를 가져온다.
   - 로컬 `pulledAtByPet[petId]` 기록이 없는 **신규 합류/공유 펫은 `1970-01-01T00:00:00Z`부터 전체 이력(`medications`, `srr_records`, `med_logs`)을 1회 Pull**한다(가족이 뒤늦게 합류해도 과거 기록 100% 수신).
   - 이미 동기화된 펫은 `server_updated_at >= lastPulledAt - 10s`(10초 안전 오버랩, `mergeRow`가 멱등 처리) 조건으로 증분 Pull 한 뒤 서버 응답 기준 시각을 `pulledAtByPet[petId]`에 저장한다.
4. **Realtime:** 그룹/펫 변경 알림 수신 시 위 증분 Pull을 호출한다.
5. **병합 규칙(`mergeRow` 순수 함수):** `updated_at` 비교(LWW, 동률 시 `id` 사전순), `deleted_at` tombstone 동일 전파, `med_logs`의 동일 `(medication_id, scheduled_slot)` 활성 중복 행은 `taken_at`이 빠른 행만 남기고 나머지를 soft delete한다.

### 10.2 로컬 → 클라우드 무손실 마이그레이션
- 로그인(`Apple` / `Google`) 후 로컬의 모든 행(`is_synced = false`)을 FK 순서로 Push한다(UUIDv4 PK 그대로 유지).
- **검증:** 서버 전체 행 수가 아니라 **"방금 업로드한 로컬 `id` 목록이 서버 테이블에 모두 존재하는지(`count(id IN localIds) === localIds.length`)"**로 검증한다(기존 계정이나 가족 그룹 데이터가 이미 서버에 있어도 정확히 통과). 검증 직후 Pull을 실행해 기존 클라우드·그룹 기록을 로컬에 병합한다.

### 10.3 계정 삭제 (`delete-account` Edge Function)
설정 → [계정 및 서버 데이터 삭제] → 확인 1회 → Edge Function(service role, 호출자 JWT 검증) 호출:
1. **가족 공유 펫 보호(공동 기록 증발 방지):** 호출자가 owner인 `care_groups`에 다른 활성 멤버가 있으면 가장 먼저 합류한 멤버에게 `care_groups.owner_user_id` **및 해당 그룹에 속한 모든 `pets.owner_user_id`**를 먼저 이전한다.
2. 다른 멤버가 없는 빈 그룹과 호출자의 **비공유 개인 `pets`**(및 하위 레코드)를 hard delete하고, `care_members`에서 호출자를 제거한다.
3. **Apple 토큰 폐기(Guideline 5.1.1(v) 필수):** Sign in with Apple 연결 계정이면 저장된 refresh token/authorization code로 `https://appleid.apple.com/auth/revoke`를 호출해 Apple 연동을 즉시 폐기한다.
4. RevenueCat 고객 삭제 API 호출 후 `auth.admin.deleteUser(uid)`를 실행한다.
5. 클라이언트: 로그아웃 후 로컬 `is_synced = false`, `group_id = null`로 초기화(기기 기록 동시 삭제 체크 시 로컬 DB·KV 초기화 후 온보딩 이동).

---

## 11. 빌드 전략: Expo Go → EAS Development Build

| Phase | 실행 환경 | 이유 |
|---|---|---|
| 1~3 | **Expo Go**(Android 실기기/에뮬레이터, iPhone 실기기) | 순수 JS 및 Expo Go 호환 모듈만 사용 (`notifications` 가드 포함) |
| 4 | **EAS Development Build**(`expo-dev-client`) | RevenueCat, 네이티브 Google/Apple Sign-In, Android 알림 실검증 |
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
- Drizzle 마이그레이션 번들: `babel-plugin-inline-import`(`.sql`) + `metro.config.js`의 `resolver.sourceExts`에 `sql`을 추가하며, Phase 1.1에서 Windows 경로 구분자 환경 스모크 테스트를 가장 먼저 통과시킨다.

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
| `measureMachine` & `useMeasureSession` | unit | 첫 탭 시작, 299ms 거부/300ms 허용, 연속 빠른 터치(stale closure 방어), 경과 시각 도달 TAP 즉시 `done`, `running` 중 `inactive`→리셋, `done` 중 `inactive`→결과 보존, `RETRY_30S` | 1 |
| i18n 키 동등성 | unit | ko/en 키 집합 일치, 빈 문자열 없음 | 1 |
| 금지 문구(`forbiddenWords.ts`) | unit | `ko.json`/`en.json` 전체 값에 금지 표현 0건(면책 키 경계 검증 포함) | 1 |
| repositories & raw CSV fallback | unit | UUID 생성, `updated_at` 갱신, soft delete 필터, Raw SQLite 비상 CSV 추출 | 1~2 |
| `buildTrendSvg` / `aggregateBuckets` | unit + snapshot | 기준선 좌표, 약 변경 마커 병합, 90일 일 평균 + 최고치 피크 보존 | 2 |
| `csvCodec` / `csvImport` | unit | BOM, 외부 엑셀/Cardalis 별칭 헤더·날짜 파싱, 2회 가져오기 멱등(중복 skip) | 2 |
| `pdfTemplate` | unit | 행 상한, 면책·참고 출처 포함, 루트 `overflow:hidden` 미사용, 금지 문구 0건 | 3 |
| `reconcileNotifications` | unit(mock) | 추가/삭제 diff, 무지개다리 펫 0건, Expo Go 가드 | 3 |
| `mergeRow` / 동기화 / 계정 삭제 | unit + mock | LWW, tombstone, 슬롯 중복 정리, 신규 그룹 합류 시 `pet_id` 전체 Pull, 로컬 ID 존재 검증 | 4 |

명령: `npx tsc --noEmit && npx jest`(Phase 완료 조건).

---

## 14. 국제화(i18n)

- 네임스페이스는 단일 JSON에 점 표기 키를 쓴다(`measure.tapHint`, `result.aboveThreshold`, `pdf.disclaimer` …).
- `expo-localization`의 `getLocales()[0].languageCode`가 `ko`면 ko, 아니면 en. 설정에서 수동으로 바꿀 수 있다(kv `locale_override`).
- 복수형: i18next `_one`/`_other`(en). ko는 단일 형태.
- 날짜·시간: `Intl.DateTimeFormat(locale, {...})`. 저장은 UTC, 표시는 기기 시간대.
- 스토어 메타데이터(앱 이름·설명·스크린샷)도 ko/en 두 벌로 준비한다(STORE_COMPLIANCE §11).
