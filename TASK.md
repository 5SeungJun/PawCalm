# PawCalm(숨결) — 전체 작업 체크리스트 (TASK)

> 진행 규칙: Phase마다 끝나면 이 파일을 갱신하고, `npx tsc --noEmit && npx jest`가 통과한 뒤 결과 요약과 검증 방법을 보고한다. **사용자 승인 전에는 다음 Phase로 넘어가지 않는다.**
> 범례: `[ ]` 미착수 · `[/]` 진행 중 · `[x]` 완료 · ✅ 완료 기준

---

## Phase 0 — 설계 및 문서화
- [x] 0.1 `docs/PRD.md` — 문제→해결 대응표, 화면별 수용 기준, 무료/Pro 매트릭스, 원칙 추적표
- [x] 0.2 `docs/ARCHITECTURE.md` — 스택/버전 정책, 폴더 구조, 측정 상태 머신, 공용 SVG/PDF, 알림, 동기화, Windows 가이드
- [x] 0.3 `docs/DB_SCHEMA.md` — 로컬 스키마(+보강 6건), 마이그레이션 정책, CSV 포맷, Supabase DDL/RLS
- [x] 0.4 `docs/STORE_COMPLIANCE.md` — 금지/허용 문구, Apple/Play 체크, 계정 삭제, 무지개다리 모드, 개인정보
- [x] 0.5 `.agents/rules/00-non-negotiables.md`, `.agents/rules/10-engineering.md` — 영구 룰
- [x] 0.6 `.gitattributes`(LF 강제), `.editorconfig`, `docs/REVIEW_LOG.md`, `docs/IDEAS_BACKLOG.md`(`AGENTS.md` 협업 규칙 반영)
- [x] 0.7 **시니어 아키텍트 적대적 리뷰 반영 및 사용자 설계 승인** (PR #1 확정)

---

## Phase 1 — Expo 스캐폴딩 & Eyes-Free 측정 코어 (Expo Go)
- [x] 1.1 프로젝트 초기화
  - `create-expo-app`(TypeScript, expo-router) → 스토어 Expo Go가 공식 지원하는 최신 안정 SDK 58(`expo ~58.1.1`) 고정(`ARCHITECTURE §2`), 루트 배경 `#000000` 설정
  - `tsconfig` strict + `noUncheckedIndexedAccess`, `@/*` alias, ESLint/Prettier, `.gitignore`(`ios/`, `android/`, `.env`)
  - Drizzle `.sql` 번들링(`babel-plugin-inline-import` + `metro.config.js`) Windows 경로 스모크 테스트 + Jest(`jest-expo` + Jest 30) 설정
  - ✅ `npx tsc --noEmit`, `npx jest`, `npx expo lint`, `npx expo install --check` 통과
- [x] 1.2 디자인 토큰 `src/theme/tokens.ts`(측정 및 인라인 완료 시트 저휘도 다크 팔레트 포함)
- [x] 1.3 i18n — `i18next` + `expo-localization`, `ko.json`/`en.json`, 단일 금지어 상수 `src/i18n/forbiddenWords.ts`
  - ✅ 테스트: ko/en 키·플레이스홀더 동등성, 금지 의료 문구 0건
- [x] 1.4 DB & Prefs — `expo-sqlite` + Drizzle 스키마 4개 테이블(`pets`, `srr_records`, `medications`, `med_logs`), `drizzle-kit generate`, `useMigrations`(`useDbMigrations` 래퍼) + Raw SQLite 비상 CSV 추출(`fallbackExportCsv`), 단일 `useAppPrefsStore`(`kv-store` `persist`), repositories(UUID/updated_at/soft delete 강제)
  - ✅ 테스트: repository 쓰기 시 UUIDv4·`updated_at`·`is_synced=false`, soft delete 제외, 비상 CSV 추출
- [x] 1.5 부트 분기 + 온보딩(3필드, 기준치 기본 30, 중립 안내)
  - ✅ AC-O1~O3 (10초 이내, 로그인/권한 팝업 0회, 재실행 후 유지)
- [x] 1.6 홈 — 펫 스위처, 7일 요약 카드(순수 `View` 미니 스파크라인 포함), 오늘의 투약 미니 리스트(빈 상태), 하단 대형 CTA
  - ✅ AC-H1~H3
- [x] 1.7 측정 엔진 — `calcBpm`, `measureMachine` 단일 reducer(300ms 게이트 + 경과 시각 도달 즉시 `done`), `useMeasureSession`(동기 `useRef` stale closure 방어, monotonic clock, `AppState` `inactive`/`background` 분기, haptics, KeepAwake)
  - ✅ 테스트: 15/30/60 BPM, 299ms 거부/300ms 허용, 연속 빠른 터치 방어, 첫 탭 시작, 종료→`done`, `running` 중 `inactive`→리셋, `done` 중 `inactive`→결과 보존, `RETRY_30S`
- [x] 1.8 측정 화면 & 인라인 완료 다크 시트(`app/measure.tsx` 단일 라우트) — `#000000` 배경 + `#0D0D0D` 완료 카드, 좌우 16dp Edge Dead-Zone + 멀티터치 무시, `idle` 호흡 카운팅 힌트(`measure.breathHint`), 15/30/60 토글, 하단 리셋, 무음 완료 햅틱, 중립 기준치 안내 + ACVIM 참고 출처(`legal.referenceSource`), 15초 기준치 초과 시 `[30초 모드로 다시 측정]`(`result.retry30s`), 태그 5종, 1줄 메모, 원탭 저장
  - ✅ AC-M1~M9, AC-R1~R3 (자동 검증 통과, 실기기 Expo Go 수동 확인 대기)
- [x] 1.9 Phase 1 시니어 아키텍트 리뷰 보완(`docs/REVIEW_LOG.md` 갱신 포함) 및 승인 완료

## Phase 2 — 히스토리 · SVG 차트 · CSV (Cardalis 호환)
- [x] 2.1 `buildTrendSvg` + `aggregateBuckets` (7/30일 원본, 90일/전체 일 평균 선 + 일 최고치 피크 보존, 기준치 점선, `medications.change_history` + `med_change` 태그 병합 마커, 초과 점 이중 인코딩)
  - ✅ 테스트: 기준선 좌표, 마커 병합, 일 최고치 피크 보존, 스냅샷, 500건 < 300ms
- [x] 2.2 히스토리 화면 — 7/30/90/전체 필터, 그래프(`SvgXml`), 일자별 리스트, 편집/soft delete(무지개다리 모드 쓰기 차단 포함)
  - ✅ AC-HI1 (500건 시드 데이터로 300ms 이내 SVG 생성 검증)
- [x] 2.3 과거 기록 수동 입력(`source='manual'`) 및 편집 화면(`app/record/[id].tsx`)
- [x] 2.4 CSV 내보내기 — UTF-8 BOM, CRLF, i18n 헤더, `expo-file-system` + `expo-sharing`
- [x] 2.5 CSV 가져오기 — `expo-document-picker`, 외부 앱/엑셀 별칭 헤더(`date/날짜/srr/호흡수` 등) 및 다중 날짜 포맷 파싱, 중복 제거, 결과 요약, 무지개다리 모드 차단
  - ✅ 테스트: BOM, 따옴표·쉼표·개행, 외부 별칭 매핑, 왕복 동일성, 2회 가져오기 멱등(AC-HI2, AC-HI3)
- [x] 2.6 마이그레이션 회귀 픽스처(이전 스키마 DB → 최신 적용 후 행 수 유지 및 additive-only 검증)
- [x] 2.7 Phase 2 시니어 아키텍트 리뷰 보완(`docs/REVIEW_LOG.md` 갱신 포함) 및 승인 완료

## Phase 3 — 수의사 PDF · 투약 알람 · 무지개다리 모드
- [x] 3.1 `pdfTemplate` — A4 1페이지(`@page` 단일 기준, 루트 `overflow:hidden` 미사용으로 하단 면책·ACVIM 출처 비절단 보장, 인라인 SVG + 투약 주석 / 12~15행 표 / 정적 QR)
  - ✅ 테스트: 행 상한, 면책·출처 포함, 금지 문구 0건 · 실기기(iOS/Android): ko/en PDF 1페이지 및 하단 면책 온전 노출 확인 대기(AC-HI4, AC-HI5)
- [x] 3.2 `generatePdf` — `expo-print` + `expo-sharing`, 무료 1회(`pdfFreeUsed`) → 이후 게이트(스텁)
- [x] 3.3 투약 관리 — 약 등록/편집/중단, `medications.change_history` 자동 스냅샷 누적, 오늘의 슬롯 체크(`med_logs.scheduled_slot`)
- [x] 3.4 로컬 알림 — 일일 트리거, 결정적 identifier, `reconcileNotifications`, Android Expo Go 안전 가드, 첫 알람 등록 시 권한 요청, Android 채널
  - ✅ 테스트(mock): 추가/삭제 diff · 무료 알람 2개 제한(AC-C4)
- [x] 3.5 홈의 오늘의 투약 미니 리스트 실제 연동
- [x] 3.6 무지개다리 모드 — 트랜잭션(`is_memorial` + 약 비활성화 + `change_history` `stop`), 알림 전체 취소, 읽기 전용 아카이브, 활성 펫 수에서 제외
  - ✅ AC-C1, AC-C2
- [x] 3.7 설정 화면 — 펫 관리, 표시 이름, 언어, 기본 측정 시간, 데이터(CSV), 법적 고지/면책/ACVIM 참고 문헌 링크
- [/] 3.8 Phase 3 보고(`docs/REVIEW_LOG.md` 갱신 포함) 및 승인 요청

## Phase 4 — Pro 가족 공유 · RevenueCat · EAS 빌드/심사 대응
- [ ] 4.1 EAS 전환 — `eas.json`(development/preview/production), `expo-dev-client`, `app.config.ts` 플러그인, 번들 ID
  - ✅ Windows에서 `eas build -p android/ios --profile development` 성공, 실기기 설치 및 Android 로컬 알림 최종 확인
- [ ] 4.2 Supabase — 프로젝트/리전 결정, 6개 서버 테이블 DDL·`server_updated_at` 트리거·완전한 RLS·`sync_push`/`join_group` RPC 마이그레이션(`DB_SCHEMA §7`), 환경변수
- [ ] 4.3 Auth — Sign in with Apple(refresh token 보관 포함) + Google, 세션 자동 갱신(강제 로그아웃 없음)
- [ ] 4.4 동기화 — Push(`sync_push` LWW + `owner_user_id` 자동 채움) → 즉시 Pull 강제, 펫별 `pulledAtByPet` 증분 Pull + 신규 합류 `pet_id` 1회 전체 Pull, `mergeRow` LWW, `med_logs` 슬롯 중복 정리, Realtime 트리거
  - ✅ 테스트: LWW·동률·tombstone·슬롯 중복·신규 그룹 합류 시 과거 데이터 100% 수신
- [ ] 4.5 로컬→클라우드 무손실 마이그레이션 — 배치 Push·재개 가능·로컬 ID 집합 서버 존재 검증 후 초기 Pull
  - ✅ 테스트: 2회 실행 멱등성, 기존 클라우드 데이터가 있는 계정에서도 검증 정상 통과
- [ ] 4.6 가족 공유 — 그룹 생성, 6자리 초대 코드/딥링크, `join_group` RPC, 닉네임, 실시간 반영
- [ ] 4.7 RevenueCat — 상품/entitlement `pro`, Paywall(복원·EULA·개인정보), 익명 구매→로그인 `Purchases.logIn` 귀속 연결, `entitlements.ts` 실연결
- [ ] 4.8 계정 삭제 — Edge Function `delete-account`(가족 공유 펫 소유권 승계 → 비공유 개인 데이터 삭제 → Apple `auth/revoke` 토큰 폐기 → RevenueCat/Auth 삭제), 클라이언트 흐름, 웹 삭제 요청 페이지
  - ✅ AC-C3 (개인 행 0건, 공유 펫 보존, Apple 재로그인 시 초기 동의 화면 확인)
- [ ] 4.9 스토어 준비 — `STORE_COMPLIANCE §11` 체크리스트 전체, 메타데이터 ko/en, 심사 노트
- [ ] 4.10 Phase 4 보고 및 최종 승인
