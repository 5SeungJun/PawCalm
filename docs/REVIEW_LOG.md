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
