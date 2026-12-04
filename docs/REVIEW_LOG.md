# PawCalm — 교차 검증 핸드오프 로그 (REVIEW_LOG)

> 규칙: `AGENTS.md` §2에 따라 각 Phase 완료 시 작성한다. 리뷰어 에이전트는 적대적 시니어 엔지니어 관점에서 결함·과잉 설계·UX 마찰을 우선 지적한다.

---

## Phase 0 — 설계 및 문서화 (2026-12-03)

### 1. 핵심 설계 의도
- **Local-First + Zero-Login 강제:** 앱 실행→온보딩(3필드)→홈→측정까지 인증·결제·알림 권한 프롬프트를 0회로 차단하고, SQLite(`expo-sqlite` + `drizzle-orm`)를 단일 원천으로 두었다. 클라우드(Supabase)는 Phase 4 Pro 전용 복제본으로만 분리했다.
- **앱·PDF 단일 SVG 출처:** `buildTrendSvg()` 순수 함수가 생성한 SVG 문자열을 앱(`SvgXml`)과 `expo-print` HTML 템플릿이 그대로 공유해 그래프 불일치와 뭉개짐을 원천 차단했다.
- **무손실·멱등 동기화 기반:** 모든 동기화 테이블에 클라이언트 생성 UUIDv4 PK, ISO-8601 UTC `created_at`/`updated_at`/`deleted_at`, `is_synced`를 통일하고, 서버 pull 커서는 클라이언트 시계 오차와 무관한 단조 증가 `server_seq`로 설계했다.
- **스키마 보강:** 차트 약 변경 마커를 위해 `medication_events` 테이블을 신설했고, 가족 동시 체크 중복 병합을 위해 `med_logs.scheduled_slot`을 추가했다.
- **Expo Go → EAS 단계적 전환:** Phase 1~3은 순수 JS/Expo SDK 모듈만 사용해 Windows에서도 Mac 없이 Expo Go로 즉시 검증하고, Phase 4에서 EAS Development Build로 일괄 전환한다.

### 2. 스스로 불안한 엣지 케이스
1. **Drizzle 마이그레이션 번들링과 Expo Go 호환성:** `babel-plugin-inline-import` + `metro.config.js`(`sql` 확장자 추가) 조합이 최신 Expo SDK 57/58의 Metro 기본 설정과 Windows 경로 구분자(`\`) 환경에서 간헐적 캐시/해석 이슈를 일으킬 수 있다. Phase 1 초반에 실기기 Expo Go로 가장 먼저 스모크 테스트해야 한다.
2. **Expo SDK 58 vs 스토어 Expo Go 버전 불일치:** 2026-12 기준 최신 `create-expo-app`이 생성하는 SDK와 앱스토어/플레이스토어 Expo Go가 지원하는 SDK가 다를 수 있어, Phase 1.1에서 실제 Expo Go 호환 버전을 먼저 확인해 고정해야 한다.
3. **`med_logs.scheduled_slot` 시간대 경계:** 가족 구성원이 서로 다른 시간대에 있거나 여행 중일 때 로컬 벽시계 문자열(`YYYY-MM-DDTHH:mm`)만으로는 같은 회차 판정이 어긋날 수 있다. MVP에서는 대부분 동일 가족·동일 시간대라는 가정을 두었으나, 시간대 변경 시나리오를 어떻게 다룰지 검토가 필요하다.
4. **PDF A4 1페이지 오버플로우:** `height: 273mm; overflow: hidden;`으로 1페이지를 강제했지만, Android WebView와 iOS WKWebView의 기본 폰트 메트릭(`Noto Sans CJK KR` vs `Apple SD Gothic Neo`) 차이로 15행 표 하단이 잘릴 위험이 있다. Phase 3 실기기 양쪽 OS에서 반드시 육안 검증이 필요하다.
5. **로컬→클라우드 마이그레이션 후 다중 기기 첫 합류:** 두 가족이 각자 무료로 같은 반려동물을 기록하다가 나중에 한 케어 그룹으로 합칠 경우, 서로 다른 `pet_id`를 가진 2마리로 보일 수 있다(자동 병합은 위험하므로 MVP에서는 "내 펫을 그룹에 공유할지 선택"으로 제한).

### 3. 다른 모델(리뷰어)에게 검증받고 싶은 포인트 3가지
1. **과잉 설계 여부 (`medication_events` & `server_seq`):** 1인 개발 6주 MVP 기준으로 `medication_events` 별도 테이블과 Supabase `server_seq` 시퀀스 + `sync_upsert` RPC 구성이 적정 복잡도인지, 아니면 더 단순하면서도 무손실을 지킬 수 있는 대안이 있는지.
2. **측정 UX 경계 조건:** 첫 탭 즉시 타이머 시작(count=1) + 300ms leading-edge 디바운스 + `onPressIn` 조합에서, (a) 마지막 1초 직전 탭이 300ms 게이트와 겹칠 때의 체감, (b) 백그라운드 전환 시 무조건 리셋(AC-M8)이 전화/알림 배너로 인한 `inactive` 상태와 혼동되지 않도록 `background`만 감지하는 것이 안전한지.
3. **스토어 심사 리스크 누락 여부:** `docs/STORE_COMPLIANCE.md`의 Apple(1.4.1, 2.5.9, 3.1.2, 4.8, 5.1.1(v)) 및 Google Play(Health apps 신고, 웹 계정 삭제 URL, `SCHEDULE_EXACT_ALARM` 미사용) 대응 중 2026년 기준 최신 심사에서 추가로 반려될 만한 사각지대가 있는지.

---

## Phase 0 — 시니어 프로덕트 아키텍트 적대적 리뷰 & 설계 확정 (2026-12-03, 오너 승인 반영)

### 1. 치명적 결함 수정 내역 (Must Fix 반영 완료)
- **가족 공유 계정 삭제 시 공동 데이터 증발 차단:** 기존 설계는 그룹 owner 위임만 하고 `pets.owner_user_id`를 그대로 두어 `ON DELETE CASCADE`로 남은 가족의 반려동물·기록이 전량 삭제되는 결함이 있었다. `delete-account` Edge Function에서 그룹에 활성 멤버가 있으면 `care_groups.owner_user_id`와 공유된 `pets.owner_user_id`를 먼저 다음 멤버에게 이전하도록 수정(`STORE_COMPLIANCE §7`, `ARCHITECTURE §10.3`).
- **케어 그룹 합류 시 과거 데이터 누락 차단 & SQL 결함 수정:** 전역 `server_seq` 커서 역전으로 인해 뒤늦게 합류한 가족 기기가 과거 기록을 못 받는 결함과 로컬에 없는 `owner_user_id NOT NULL` 충돌, `care_groups`·`care_members` 쓰기 RLS 누락을 모두 수정했다. `server_updated_at` + 신규 공유 `pet_id` 1회 전체 Pull(`epoch 0`) + Push 직후 즉시 Pull 강제로 정합성 확보(`DB_SCHEMA §7~8`, `ARCHITECTURE §10`).
- **측정 300ms 게이트 Stale Closure & `AppState` 왜곡 차단:** 연속 빠른 터치 시 React 리렌더 전 클로저 참조로 300ms 게이트가 뚫리지 않도록 `useMeasureSession`에 동기 `useRef` 상태 판정을 도입했고, `TAP` 시점에도 경과 시간 도달 시 즉시 `done` 전이, `running` 중 `inactive`/`background` 진입은 리셋하되 `done` 상태에서는 결과값을 보존하도록 명세(`ARCHITECTURE §5`).
- **마이그레이션 실패 시 Raw SQLite 비상 CSV 탈출구 명시:** Drizzle 마이그레이션 실패 상태에서는 Drizzle ORM 조회가 불가능하므로 Raw `expo-sqlite` 쿼리(`fallbackExportCsv`)로 추출하도록 보완(`DB_SCHEMA §5`).
- **A4 PDF 면책 문구 잘림 & Expo Go 알림 가드 & 스토어 심사 보강:** 루트 `overflow: hidden` 제거로 하단 면책 문구 비절단 보장(`ARCHITECTURE §7`), Android Expo Go `expo-notifications` 환경 가드(`ARCHITECTURE §2`), Apple Guideline 5.1.1(v)용 Sign in with Apple 토큰 폐기(`appleid.apple.com/auth/revoke`), Apple Guideline 1.4.1용 ACVIM 학술 참고 문헌 출처(`legal.referenceSource`), 금지어 단일 상수(`forbiddenWords.ts`) 통일 완료(`STORE_COMPLIANCE §2~7`, `00-non-negotiables.md`).

### 2. 과잉 설계 제거 내역 (Cut 완료)
- `server_seq` 시퀀스 + 7개 트리거 + 테이블별 커스텀 `sync_upsert` RPC 제거 → `server_updated_at` + 펫 단위 Pull로 경량화.
- `medication_events` 독립 테이블 및 수동 이벤트 CRUD 제거 → `medications.change_history` JSON 스냅샷 배열 + `srr_records`의 `'med_change'` 태그 병합으로 단순화(로컬 동기화 테이블 5개 → 4개).
- `downsample.ts`(LTTB) 제거 → 7/30일 원본 포인트 + 90일/전체 일 단위 버킷 집계(`aggregateBuckets.ts`, 일 평균 선 + 일 최고치 피크 보존).
- `tapGate.ts` 중복 분리 및 다중 Zustand 스토어 제거 → `measureMachine.ts` 단일 게이트 및 `useAppPrefsStore`(`kv-store` `persist`) 단일 스토어로 통합.

### 3. 채택된 `[Now - 즉시 반영]` 제품·UX 개선 5건 (오너 승인 완료)
1. **측정~완료 단일 다크 모달 통합:** `app/measure-result.tsx`(`formSheet`) 별도 라우트를 제거하고 `app/measure.tsx` 내부 인라인 저휘도 다크 시트(`#0D0D0D`)로 통합해 라이트 모드 OS에서도 야간 눈부심(Flashbang) 0건 보장.
2. **15초 모드 기준치 초과 시 `[30초 모드로 다시 측정]`(`result.retry30s`) 원탭 보조 액션 제공:** 양 끝점 양자화 오차(+4 BPM)로 인한 심야 불안 및 오측정 저장 완화.
3. **한 손 파지 오터치 차단:** 좌우 16dp Edge Dead-Zone 패딩 및 멀티터치(`touches.length > 1`) 무시 적용.
4. **초보 보호자 2배 카운팅 방지 힌트(`measure.breathHint`):** `idle` 상태에서 가슴이 한 번 오르내릴 때 1회 탭 안내 표시 후 첫 탭 시 숨김.
5. **Cardalis·외부 엑셀 난민용 유연한 CSV 가져오기:** 흔한 한/영 컬럼 별칭(`date`, `날짜`, `srr`, `rr`, `호흡수` 등)과 `YYYY.MM.DD`/`YYYY/MM/DD` 날짜 자동 매핑(`DB_SCHEMA §6`).
- MVP 범위 밖 `[Later]` 4건은 `docs/IDEAS_BACKLOG.md` #6~#9에 누적 기록 완료.

---

## Phase 1 — Expo 스캐폴딩 & Eyes-Free 측정 코어 (2026-12-03)

### 1. 핵심 설계 의도
- **Expo SDK 58 고정 + Windows/Jest 30 호환 기반:** 스토어 배포 Expo Go 58.x에 맞춰 SDK 58(`expo ~58.1.1`, RN `0.88.1`, React `19.3.0`, TypeScript `~6.0.3`, `jest-expo ~58.0.16`)을 고정했다. `babel-plugin-inline-import` + `metro.config.js`(`.sql` 확장자)와 Jest 전용 `jest/rawSqlTransformer.js`를 분리 구성해 Metro 번들링과 Jest 테스트 양쪽에서 Drizzle 마이그레이션 SQL을 동일하게 로드한다.
- **UI ↔ Drizzle ORM 완전 격리:** `useMigrations`, `useActivePets`, `usePet7DaySummary`를 모두 `src/db/hooks/`로 캡슐화해 `app/`과 `src/features/` 어디에서도 `drizzle-orm`을 직접 import하지 않도록 강제했다. 또한 `fallbackExportCsv.ts`는 Drizzle을 전혀 import하지 않고 raw SQLite(`getAllSync('SELECT * FROM srr_records')`)로 동적 컬럼을 추출해 마이그레이션 장애 시에도 기록을 구출할 수 있다.
- **Stale Closure 없는 단일 측정 머신 & OLED 다크 통합:** `measureMachine.ts` 하나에 300ms leading-edge 게이트, 경과 시각 초과 시 지연 탭 배제 후 즉시 `done` 전이, `running` 중 `APP_INACTIVE` 리셋 / `done` 중 결과 보존, `RETRY_30S`를 집약했다. `useMeasureSession`은 `stateRef`를 동기적으로 먼저 갱신해 React 리렌더 전 50ms 연타도 완벽히 차단한다. `MeasureScreen`과 인라인 `MeasureResultSheet`는 `app/measure.tsx` 단일 `#000000`/`#0D0D0D` 다크 모달 안에서 전환되어 OS 라이트 모드에서도 흰색 플래시가 발생하지 않는다.
- **실제 SQLite DDL 기반 리포지토리 검증:** Node 22 내장 `node:sqlite`로 `expo-sqlite` sync 어댑터(`src/db/testing/inMemorySqlite.ts`)를 구현해 `drizzle-kit generate`가 생성한 실제 `0000_simple_darkstar.sql`과 `CHECK` 제약·외래키·Soft Delete·7일 집계를 검증했다.

### 2. 스스로 불안한 엣지 케이스
1. **iOS/Android 실기기 Expo Go 부팅 및 제스처 충돌:** Jest와 `tsc`는 모두 통과했으나, 원격 Linux 환경에서는 iPhone/Android 실기기 Expo Go를 직접 띄워보지 못했다. 특히 `MeasureScreen`의 안쪽 `View` `onTouchStart`가 Android `fullScreenModal` 전환 애니메이션 또는 iOS 하단 홈 인디케이터 스와이프와 경합할 여지가 있다(`SafeAreaView` 및 `gestureEnabled: false`로 완화했으나 실기기 확인 필요).
2. **`useAppPrefsStore` 초기 하이드레이션과 `SplashScreen.hideAsync()` 타이밍:** `expo-sqlite/kv-store`의 `getItemSync`를 쓰는 동기 `StateStorage`와 Zustand `persist` 조합에서 `onRehydrateStorage` 콜백이 동기 호출되어도 첫 렌더 이후 상태 갱신이 1프레임 발생할 수 있다. `bootBlank`(`#000000`)가 그 사이를 가려주지만, Android 저사양 기기에서 스플래시 전환 깜빡임이 없는지 실기기 확인이 필요하다.
3. **고정 `16dp` Edge Dead-Zone과 소형 화면 기기:** 320~360dp 폭의 소형 폰에서는 좌우 각 16dp(총 32dp) 제외 시에도 288dp 이상이 남아 충분하나, `MeasureScreen`에서 `onTouchStart` 시 `e.nativeEvent.pageX`가 Android 일부 터치 드라이버에서 `locationX`와 다르게 보고되거나 비동기 풀링되는지 실기기 확인이 필요하다.

### 3. 다른 모델(리뷰어)에게 검증받고 싶은 포인트 3가지
1. **`useMeasureSession.ts`의 동기 `stateRef` + `setState` 동기화:** React 19의 Strict Mode(개발 모드 이중 마운트) 및 동시성 렌더링 하에서 `stateRef`와 `state`가 어긋날 수 있는 시나리오(예: `setDuration` 직후 또는 `TICK` 경계와 `TAP`이 같은 프레임에 겹칠 때)가 있는지 검토 요청.
2. **인라인 `MeasureResultSheet` 키보드 및 스크롤 UX:** `KeyboardAvoidingView` + `ScrollView(justifyContent: 'flex-end')` 조합이 Android `adjustResize`와 iOS에서 1줄 메모 입력 시 `[기록 저장]` CTA를 가리지 않고 자연스럽게 밀어 올리는지 확인 요청.
3. **Repository 계층의 `useLiveQuery` 의존성 & 홈 7일 요약 일관성:** `usePet7DaySummary`가 `srr_records` 전체(해당 펫, 미삭제)를 읽어 JS에서 최근 7일 필터링(`compute7DaySummary`)하는 방식이 장기 사용자(수천 건) 시 홈 진입 프레임 드랍을 유발할 수 있는지, Phase 2 이전에 SQL `gte` 조건으로 좁히는 편이 나을지 검토 요청.

---

## Phase 1 — 시니어 프로덕트 아키텍트 적대적 리뷰 & 코드 보완 완료 (2026-12-04, 오너 승인 반영)

### 1. 치명적 결함 및 영구 규칙 위반 수정 (Must Fix 반영 완료)
- **측정 완료 화면의 네이티브 `Alert.alert` 야간 눈부심 차단 (`AC-M9`):** 라이트 모드 OS의 Expo Go 환경에서 `Alert.alert`가 흰색 시스템 다이얼로그를 띄우는 문제를 제거하고, `MeasureScreen.tsx` 내부 인라인 저휘도 다크 확인 배너(`tokens.measure.*`)로 교체했다.
- **공유 파일명 금지어 노출 제거 (`R3`):** `fallbackExportCsv.ts`의 백업 파일명(`pawcalm_emergency_backup_...`)에 금지어 `emergency`가 포함된 결함을 `pawcalm_recovery_backup_...` 및 `buildFallbackCsvFromSqlite` / `shareFallbackCsv`로 일괄 수정하고, 프로덕션 문자열 리터럴 전체 스캔 테스트를 `i18n.keys.test.ts`에 추가했다.
- **무지개다리 모드 쓰기 원천 차단 & 빈 펫 복구 가드 (`R3` / `AC-C2`):** `srrRepo`(`createSrrRecord`, `updateSrrRecord`, `softDeleteSrrRecord`)와 `MeasureScreen`에서 `isMemorial === true` 펫에 대한 쓰기·진입을 차단하고, `useLiveQuery` 초기 로드(`isLoaded`) 완료 후 활성 펫이 0마리인 비정상 상태에서 빈 검은 화면 대신 `/onboarding`으로 복구하도록 보강했다.
- **홈 7일 요약 풀스캔 제거 & 웜 스타트 윈도우 갱신:** `petsRepo.activePetsQuery`와 `srrRepo.recentSrrRecordsQuery`(`gte` 인덱스 조건)로 쿼리를 단일화하고, `AppState === 'active'` 복귀 시 기준 시각(`nowMs`)을 갱신해 7일 경과 기록이 요약에 남는 정합성 버그를 해결했다.
- **좀비 완료 햅틱 취소 & Android 키보드 가림·부트 깜빡임·접근성 이중 인코딩·아이콘 의존성 누락 보완:** `@expo/vector-icons` 런타임 모듈 해석 시 누락되어 있던 `expo-font`·`expo-asset` 패키지와 config plugin을 설치·등록했고, `hapticPatterns.ts`에 `cancelHapticPatterns` 세대 토큰 도입, `app.config.ts` `softwareKeyboardLayoutMode: 'resize'` + Android `KeyboardAvoidingView`(`behavior="height"`), `app/_layout.tsx` `i18nReady` 대기, `SummaryCard` 다이아몬드 마커 및 `MeasureResultSheet` 배너 아이콘 이중 인코딩(`PRD §8`), `APP_INACTIVE` 중단 안내(`measure.interruptedHint`), Dead-Zone 단일화를 완료했다.

### 2. 백로그 반영
- `[Later]` 신규 항목 #11(저휘도 주변시 탭 파동 옵션)을 `docs/IDEAS_BACKLOG.md`에 누적 기록 완료.

---

## Phase 2 — 히스토리 · SVG 차트 · CSV (Cardalis 호환) (2026-12-04)

### 1. 핵심 설계 의도
- **앱·PDF 공용 순수 SVG 차트 엔진 (`buildTrendSvg.ts` + `aggregateBuckets.ts`):** LTTB 없이 7일/30일은 원본 포인트(`raw`), 90일/전체는 로컬 달력 일자별 버킷 집계(`daily`: 일 평균 추세선 + 일 최고치 기준치 초과 다이아몬드 피크 보존)로 구현해 수의사가 장기 추이에서도 이상 피크를 놓치지 않게 했다. 차트 팔레트(`tokens.chart.appDark` / `tokens.chart.print`)는 `src/theme/tokens.ts`에 통합해 컴포넌트·빌더 내 hex 리터럴을 0건으로 유지했고, 500건 90일 시드 SVG 생성이 300ms 이내에 끝남을 단위 테스트로 검증했다.
- **투약 변경 마커 단일 병합 (`mergeMedicationMarkers`):** 별도 이벤트 테이블 없이 `medications.changeHistory`(비활성 포함, 삭제 제외)와 `srr_records.contextTags`의 `'med_change'` 기록을 시각순 병합·분 단위 중복 제거해 차트 수직 점선 + 번호 배지(`1, 2, ...`)와 하단 주석 리스트로 노출했다.
- **Cardalis·외부 엑셀 난민용 UTF-8 BOM CSV 코덱 및 멱등 가져오기 (`csvCodec.ts`, `csvImport.ts`):** `DB_SCHEMA.md` §6의 한/영 별칭 헤더(`날짜/호흡수/비고/상태`, `Date/SRR/Notes` 등)와 `YYYY.MM.DD`/`YYYY/MM/DD` 날짜 자동 파싱, RFC 4180 따옴표·개행 이스케이프, UUID + `(petId, 분 단위 시각, bpm)` 이중 중복 제거로 같은 파일을 여러 번 가져와도 100% 멱등하다.
- **무지개다리 모드 쓰기 이중 차단:** `HistoryScreen`·`RecordRowItem`·`RecordEditorScreen` UI에서 수동 입력·편집·삭제·CSV 가져오기를 숨김/차단(열람 및 CSV 내보내기만 허용)하고, `srrRepo` 및 `importSrrCsvForPet`에서도 `pet.isMemorial === true` 시 즉시 예외를 던져 우회 쓰기를 원천 차단했다.
- **마이그레이션 회귀 픽스처 (`migrationRegression.test.ts`):** 번들된 모든 SQL 마이그레이션에 `DROP`/`RENAME`이 없음을 자동 검증하고, v0 시드 DB에 순차 마이그레이션을 적용한 뒤 행 수 100% 보존 및 `PRAGMA integrity_check`/`foreign_key_check`를 통과시켰다.

### 2. 스스로 불안한 엣지 케이스
1. **`DateTimePicker` Android/iOS UX 차이 (`RecordEditorScreen.tsx`):** iOS에서는 `spinner` 인라인 피커가 열려 있고 Android에서는 네이티브 다이얼로그가 뜬 뒤 `setPickerMode(null)`로 닫히도록 분기했으나, Android 실기기에서 날짜/시각 연속 선택 시 다이얼로그 재오픈 타이밍이나 다크 테마 대비가 어색하지 않은지 실기기 확인이 필요하다.
2. **CSV 대용량 가져오기 시 동기 루프 성능:** `importSrrCsvForPet`가 행마다 `srrRecordIdExists` + `createSrrRecord`를 개별 트랜잭션으로 실행한다. 수백 건 수준에서는 빠르지만, 수천 건 CSV를 한 번에 가져올 경우 단일 SQLite 트랜잭션으로 묶지 않으면 쓰기 지연이 생길 수 있다.
3. **긴 히스토리 리스트 렌더링 (`ScrollView` vs `SectionList`):** 현재 `HistoryScreen`은 차트 + 액션 바 + 일자별 그룹을 단일 `ScrollView`로 렌더링한다. 수백~수천 건이 쌓인 장기 사용자에서는 `SectionList` 가상화로 전환하는 편이 메모리·초기 프레임에 유리하다.

### 3. 다른 모델(리뷰어)에게 검증받고 싶은 포인트 3가지
1. **CSV 가져오기 중복 제거 정책의 경계 조건:** 현재 `id`가 유효한 UUID일 때는 DB의 기존 `id` 존재 여부만 확인하고, `id`가 없을 때만 `(minute, bpm)` 키로 중복을 건너뛴다. 외부 앱에서 Export→재생성된 새 UUID가 기존 수동 입력 행과 같은 분·같은 BPM을 가질 때도 `(minute, bpm)` 중복으로 막아야 할지, 아니면 의도적 같은 분 2회 재측정을 허용해야 할지 검토 요청.
2. **`HistoryScreen`의 `all` 기간 범위 계산과 단일 포인트 차트 표현:** 기록이 1건뿐인 상태에서 `전체` 기간을 선택하면 `range.from === minT`이고 `range.to === nowMs`가 되어 점이 좌측 끝에 붙는다. 단일 포인트일 때 앞뒤 패딩(예: ±12시간)을 주는 편이 시각적으로 나을지 검토 요청.
3. **`RecordEditorScreen` 편집 모드에서 `source`·`tapCount` 정합성:** 탭으로 측정한 기록(`source: 'tap'`, `tapCount: 12`, `durationSec: 30`)의 BPM을 편집 화면에서 직접 수정할 때 기존 `tapCount`가 그대로 남으면 PDF/CSV에서 `tapCount × multiplier !== bpm` 불일치가 생길 수 있다. 편집으로 BPM이 변경되면 `tapCount`/`durationSec`을 null로 초기화하거나 `source`를 유지하는 정책 중 무엇이 맞는지 검토 요청.

---

## Phase 2 — 시니어 프로덕트 아키텍트 적대적 리뷰 & 코드 보완 완료 (2026-12-04, 오너 승인 반영)

### 1. 치명적 결함 및 데이터 정합성 보완 (Must Fix 반영 완료)
- **CSV 백업 재가져오기 시 Soft-Delete 복원·타 펫 UUID 격리·단일 트랜잭션 래핑 (`csvImport.ts`, `srrRepo.ts`):**
  - 기존 코드는 `srrRecordIdExists`가 삭제된 행(`deletedAt !== null`)까지 포함해 `skippedDuplicates`로 처리하므로, 실수로 기록 삭제 후 백업 CSV를 다시 가져와도 복원되지 않는 유실 결함이 있었다. `getSrrRecordAnyStateById` + `restoreSrrRecord`를 도입해 동일 `petId`의 삭제된 백업 행은 복원하고, 다른 `petId`에 속한 UUID 행은 PK 충돌 없이 새 UUIDv4를 발급해 가져오도록 수정했다.
  - 외부 앱에서 매번 새 랜덤 UUID를 붙여 내보낸 파일도 `(분 단위 시각, bpm)` 키로 일관되게 중복 차단하며, 전체 가져오기 루프를 단일 `dbInstance.transaction`으로 감싸 대용량 CSV 임포트 시 500회 LiveQuery 재실행 스래싱과 부분 커밋을 방지했다.
- **엑셀 수식 인젝션 방어 & 한/미 엑셀 재저장 날짜 파서 강화 (`csvCodec.ts`):**
  - `memo`·`measured_by` 셀이 `=`, `+`, `-`, `@`로 시작할 때 OWASP CSV Formula Injection 방어(`'` 접두 이스케이프 및 파싱 시 역복원)와 내보내기 파일명 특수문자 정제를 적용했다.
  - 한국/미국 엑셀이 재저장하며 변형하는 `2026. 11. 1. 오후 11:15:00`, `2026-11-01 오전 12:05`, `11/01/2026 11:15 PM`, 초 없는 ISO 문자열을 정규식으로 정밀 파싱하고, Hermes 엔진에서 비표준 문자열 오파싱 위험이 있는 `new Date(trimmed)` 폴백을 제거했다.
- **직접 BPM 수정 시 잔존 `tapCount`/`durationSec` 초기화 & 동기 펫 조회 (`RecordEditorScreen.tsx`):**
  - 탭 측정 기록(`source: 'tap'`)의 BPM을 직접 수정하거나 탭 횟수 재계산 모드로 변경할 때 `tapCount × 배수 !== bpm` 모순이 남지 않도록 `direct` 모드 BPM 변경 시 `{ durationSec: null, tapCount: null, source: 'manual' }`로 정리하고, 편집 화면에서도 `direct`/`taps` 토글을 허용했으며 `useActivePets()` 비동기 대기 대신 동기 `getPetById`를 사용하도록 단순화했다.
- **모바일 차트 축소 깨짐 해결 & 단일 포인트/동일 날짜 축 보정 (`HistoryScreen.tsx`, `buildTrendSvg.ts`):**
  - `680×260` 고정 viewBox를 `height={210}` 박스에 구겨 넣어 모바일에서 글자가 ~5dp로 축소되고 상하 여백이 뜨던 문제를 `360×196` 모바일 최적 크기 + `aspectRatio` 컨테이너로 해결했다(Phase 3 PDF는 `680×240` `print` 모드로 독립 호출).
  - `'all'` 기간에서 기록이 1건이거나 24시간 미만일 때 최소 `±12시간` 패딩을 부여해 점이 Y축에 붙지 않게 했고, 당일 다회 측정 시 X축에 같은 날짜 라벨이 4번 중복 출력되던 현상을 인접 중복 억제로 해결했다.
- **장기 기록 `SectionList` 가상화 & `[Now]` UX 보강 (`HistoryScreen.tsx`):**
  - 단일 `ScrollView` 전체 마운트를 `SectionList` 가상화(`ListHeaderComponent` + 일자별 섹션)로 전환해 수백~수천 건 누적 시 프레임 드랍을 예방했다.
  - 차트 카드 하단에 선택 기간 요약 바(`평균 · 최저 · 최고 · 기준치 초과 건수`)를 추가해 진료실 브리핑 가독성을 높였고, CSV 가져오기 오류 발생 시 실패 행 번호(최대 3개)를 함께 안내하도록 개선했다.

### 2. 백로그 반영
- `[Later]` 신규 항목 #12(추이 차트 터치 크로스헤어 & 포인트 상세 툴팁)를 `docs/IDEAS_BACKLOG.md`에 누적 기록 완료.

---

## Phase 3 — 구현 핸드오프 (2026-12-04, `feat/phase-3-pdf-care-settings`)

### 1. 핵심 설계 의도
- **수의사 1페이지 A4 PDF (`pdfTemplate.ts`, `qrSvg.ts`, `generatePdf.ts`):**
  - `buildTrendSvg(..., { width: 680, height: 240, theme: 'print' })` 공용 SVG를 그대로 인라인 삽입해 앱 차트와 동일한 추세선·초과 다이아몬드·투약 변경 마커 번호를 출력한다.
  - `@page { size: A4 portrait; margin: 12mm; }`를 단일 페이지 크기로 사용하고 루트 `.page`/`html`/`body`에 `overflow: hidden`을 절대 넣지 않아, OS별 폰트 메트릭 차이로 문서가 길어져도 하단 중립 면책 문구(`legal.disclaimerShort`)와 ACVIM 출처(`legal.referenceSource`)가 절대 잘리지 않도록 설계했다(`AC-HI4`, `AC-HI5`, Apple 1.4.1).
  - 최근 기록 표는 투약 주석이 있으면 최대 12행, 없으면 최대 15행으로 상한을 강제해 1페이지 밀도를 유지하고, 외부 라이브러리 없는 정적 인라인 SVG QR(`qrSvg.ts`)과 `tokens.pdf.*` 팔레트(hex 리터럴 0건)를 사용했다.
  - 무료 티어는 `getEntitlements(isPro).canExportPdf(pdfFreeUsed)` 단일 진입점으로 생애 첫 1회만 허용하고, `printToFileAsync` + `shareAsync` 성공 직후에만 `markPdfFreeUsed()`를 호출한다.
- **투약 관리 · 홈 연동 · 로컬 알림 (`medsRepo.ts`, `usePetMedications.ts`, `medSlots.ts`, `notifications.ts`, `CareScreen.tsx`, `TodayMedsMini.tsx`):**
  - 모든 Drizzle 쿼리를 `src/db/repositories/`에 캡슐화하고(`app/`, `src/features/`, `src/db/hooks/` 내 `drizzle-orm` 연산자 import 0건), `medsRepo`에 무지개다리 모드 쓰기 차단 및 `scheduledSlot`(`YYYY-MM-DDTHH:mm`) 중복 방지 + `undoMedicationDose`를 추가했다.
  - 앱 부팅·온보딩·홈 진입 시 알림 권한 요청은 0회이며, 사용자가 **최초 투약 알람을 저장하는 시점**에만 `ensureNotificationPermission()`을 호출한다. Android Expo Go(`Platform.OS === 'android' && ExecutionEnvironment.StoreClient`)에서는 크래시 없이 안전하게 스킵하고 인라인 안내 배너만 표시한다(`SCHEDULE_EXACT_ALARM` 미추가).
  - 결정적 식별자 `med:${medicationId}:${hhmm}` 기반 `reconcileNotifications`로 추가/삭제 diff를 멱등 동기화하며, 무료 티어는 전체 살아있는 반려동물 기준 **활성 알람 슬롯 최대 2개**로 제한한다(`AC-C4`).
- **무지개다리 모드 & 설정 화면 (`petsRepo.ts`, `memorial.ts`, `SettingsScreen.tsx`, `PetFormCard.tsx`):**
  - `transitionPetToMemorialTransaction` 단일 SQLite 트랜잭션으로 ① `pets.is_memorial = true` + `memorial_at`, ② 해당 펫의 모든 활성 약 비활성화(`is_active = false`) + `change_history` `stop` 스냅샷 추가를 원자적으로 처리한 직후 `cancelNotificationsForPet(petId)`로 해당 펫의 예약 알림을 전량 취소한다(잔존 알림 0건 보장, `AC-C1`, `AC-C2`).
  - 설정 화면에서는 2단계 차분한 인라인 확인(축하/경고 색채 및 결제 유도 배제)으로 무지개다리 모드 전환을 제공하며, 전환된 펫은 `countLivingPets`에서 제외되어 무료 티어에서도 새 반려동물을 등록할 수 있다. 표시 이름·언어(`system`/`ko`/`en`)·기본 측정 시간(`15`/`30`/`60`)·CSV 내보내기/가져오기·법적 면책 및 ACVIM 원문 링크를 통합했다.

### 2. 스스로 불안한 엣지 케이스
1. **PDF 공유 시트 취소 시 `pdfFreeUsed` 소비 타이밍 (`generatePdf.ts`):** `expo-sharing`의 `shareAsync`는 사용자가 OS 공유 시트를 열었다가 실제로 저장/전송하지 않고 닫아도 정상 resolve된다. 현재는 `shareAsync` resolve 직후 `markPdfFreeUsed()`를 호출하므로, 무료 1회 체험 사용자가 실수로 공유 시트를 닫으면 무료 1회가 소비될 수 있다(다만 `expo-sharing` API 자체는 공유 완료 vs 취소 여부를 반환하지 않는 플랫폼 제약이 있다).
2. **투약 편집 시 `reconcileNotifications`의 내용(약 이름/용량) 변경 감지 (`notifications.ts`):** 현재 `reconcileNotifications`는 `identifier`(`med:${medicationId}:${hhmm}`) 집합으로 diff를 계산한다. 사용자가 복용 시각(`hhmm`)은 그대로 두고 **약 이름이나 용량만 수정**한 경우 기존 식별자가 그대로 남아 알림 본문 텍스트가 이전 용량으로 유지될 수 있다.
3. **Android Expo Go / iOS 실기기 PDF 페이지 넘침 및 CJK 폰트 메트릭 (`pdfTemplate.ts`):** 단위 테스트로 `@page`·`overflow: hidden` 미사용·12/15행 상한을 검증했지만, iOS AirPrint WebKit과 Android Chromium WebView의 실제 A4 1페이지 렌더링 높이 및 긴 메모(100자)가 여러 행에 들어갈 때 2페이지로 넘어가는지 여부는 실기기 확인이 필요하다.

### 3. 다른 모델(리뷰어)에게 검증받고 싶은 포인트 3가지
1. **`reconcileNotifications`에서 시각은 같고 약 이름/용량만 바뀐 경우 갱신 전략:** 매번 `existingIds`에 있더라도 `content.title`/`content.body`를 비교해 달라졌으면 cancel→reschedule 하도록 보강해야 할지, 아니면 식별자에 해시를 포함할지 검토 요청.
2. **무지개다리 모드 전환 후 `activePetId` UX 동작 (`SettingsScreen.tsx`):** 현재 반려동물을 무지개다리 모드로 전환해도 `activePetId`는 그대로 해당 펫을 가리키므로, 사용자가 홈 탭으로 돌아가면 차분한 추억 보관함 배너 + `[기록 보러 가기]` CTA가 보인다. 다른 살아있는 반려동물이 이미 있는 경우에도 현재 선택을 유지하는 편이 자연스러운지, 아니면 다른 살아있는 펫으로 자동 전환하는 편이 나은지 검토 요청.
3. **`CareScreen` 무료 2슬롯 계산식 (`handleFormSubmit`):** `payload.scheduleTimes.length > prevMedSlots && !entitlements.canAddReminderSlot(projectedTotalSlots - 1)` 조건이 편집 시 기존 2슬롯 약의 시각을 1개 변경(예: `08:00, 20:00` → `09:00, 21:00`)할 때는 허용하고, 3번째 슬롯 추가 시에만 차단하는지 경계값(0→1, 1→2, 2→2, 2→3, 다펫 합산) 검증 요청.

