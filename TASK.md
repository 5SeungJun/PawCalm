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
- [ ] 0.7 **사용자 설계 검토 및 승인** ← 현재 단계

---

## Phase 1 — Expo 스캐폴딩 & Eyes-Free 측정 코어 (Expo Go)
- [ ] 1.1 프로젝트 초기화
  - `create-expo-app`(TypeScript, expo-router) → 스토어 Expo Go가 여는 SDK로 고정(ARCHITECTURE §2)
  - `tsconfig` strict + `noUncheckedIndexedAccess`, `@/*` alias, ESLint/Prettier, `.gitignore`(`ios/`, `android/`, `.env`)
  - Jest(`jest-expo`) + Testing Library 설정
  - ✅ `npx expo start`로 Expo Go(Android/iOS) 실행, `npx tsc --noEmit` 통과
- [ ] 1.2 디자인 토큰 `src/theme/tokens.ts`(측정 블랙 팔레트 포함)
- [ ] 1.3 i18n — `i18next` + `expo-localization`, `ko.json`/`en.json`
  - ✅ 테스트: ko/en 키 동등성, 금지 의료 문구 0건
- [ ] 1.4 DB — `expo-sqlite` + Drizzle 스키마 5개 테이블, `drizzle-kit generate`, `useMigrations`, KV 래퍼, repositories(UUID/updated_at/soft delete 강제)
  - ✅ 테스트: repository 쓰기 시 UUIDv4·`updated_at`·`is_synced=false`, soft delete 행 조회 제외
- [ ] 1.5 부트 분기 + 온보딩(3필드, 기준치 기본 30)
  - ✅ AC-O1~O3 (10초 이내, 로그인/권한 팝업 0회, 재실행 후 유지)
- [ ] 1.6 홈 — 펫 스위처, 7일 요약 카드, 오늘의 투약 미니 리스트(빈 상태), 하단 대형 CTA
  - ✅ AC-H1~H3
- [ ] 1.7 측정 엔진 — `calcBpm`, `createTapGate(300)`, `measureMachine` reducer, `useMeasureSession`(monotonic clock, AppState, haptics, KeepAwake)
  - ✅ 테스트: 15/30/60 BPM, 299ms 거부/300ms 허용, 첫 탭 시작, 종료→done, 리셋/모드 변경/백그라운드→idle, 종료 후 탭 무시
- [ ] 1.8 측정 화면 UI — `#000000`, 전체 화면 탭(`onPressIn`), 15/30/60 토글, 저휘도 프로그레스, 하단 리셋, 무음 완료 햅틱 패턴
  - ✅ AC-M1~M9 (실기기 확인: 어두운 방, 화면 꺼짐 없음, 소리 없음)
- [ ] 1.9 측정 완료 시트 — BPM, 중립 기준치 안내, 태그 5종, 1줄 메모, 저장/재측정
  - ✅ AC-R1~R3
- [ ] 1.10 Phase 1 보고 및 승인 요청

## Phase 2 — 히스토리 · SVG 차트 · CSV
- [ ] 2.1 `buildTrendSvg` + LTTB 다운샘플 (기준치 점선, 약 변경 마커, 초과 점 이중 인코딩)
  - ✅ 테스트: 기준선 좌표, 마커 수, 점 수 ≤ maxPoints, 스냅샷
- [ ] 2.2 히스토리 화면 — 7/30/90/전체 필터, 그래프(`SvgXml`), 일자별 리스트, 편집/soft delete
  - ✅ AC-HI1 (500건 시드 데이터로 렌더링 300ms 이내)
- [ ] 2.3 과거 기록 수동 입력(`source='manual'`), 수동 `medication_events` 추가
- [ ] 2.4 CSV 내보내기 — UTF-8 BOM, CRLF, i18n 헤더, `expo-file-system` + `expo-sharing`
- [ ] 2.5 CSV 가져오기 — `expo-document-picker`, ko/en/key 헤더 매핑, 중복 제거, 결과 요약
  - ✅ 테스트: BOM, 따옴표·쉼표·개행, 왕복 동일성, 2회 가져오기 멱등(AC-HI2, AC-HI3)
- [ ] 2.6 마이그레이션 회귀 픽스처(이전 스키마 DB → 최신 적용 후 행 수 유지)
- [ ] 2.7 Phase 2 보고 및 승인 요청

## Phase 3 — 수의사 PDF · 투약 알람 · 무지개다리 모드
- [ ] 3.1 `pdfTemplate` — A4 1페이지(헤더 요약 / 인라인 SVG + 투약 주석 / 15행 표 / 면책 + 정적 QR)
  - ✅ 테스트: 행 상한, 면책 포함, 금지 문구 0건 · 실기기: ko/en PDF 1페이지, 오프라인 한글
- [ ] 3.2 `generatePdf` — `expo-print` + `expo-sharing`, 무료 1회(`pdf_free_used`) → 이후 게이트(스텁)
- [ ] 3.3 투약 관리 — 약 등록/편집/중단, `medication_events` 자동 기록, 오늘의 슬롯 체크(`med_logs.scheduled_slot`)
- [ ] 3.4 로컬 알림 — 일일 트리거, 결정적 identifier, `reconcileNotifications`, 첫 알람 등록 시 권한 요청, Android 채널
  - ✅ 테스트(mock): 추가/삭제 diff · 무료 알람 2개 제한(AC-C4)
- [ ] 3.5 홈의 오늘의 투약 미니 리스트 실제 연동
- [ ] 3.6 무지개다리 모드 — 트랜잭션, 알림 전체 취소, 읽기 전용 아카이브, 활성 펫 수에서 제외
  - ✅ AC-C1, AC-C2
- [ ] 3.7 설정 화면 — 펫 관리, 표시 이름, 언어, 기본 측정 시간, 데이터(CSV), 법적 고지/면책
- [ ] 3.8 Phase 3 보고 및 승인 요청

## Phase 4 — Pro 가족 공유 · RevenueCat · EAS 빌드/심사 대응
- [ ] 4.1 EAS 전환 — `eas.json`(development/preview/production), `expo-dev-client`, `app.config.ts` 플러그인, 번들 ID
  - ✅ Windows에서 `eas build -p android/ios --profile development` 성공, 실기기 설치
- [ ] 4.2 Supabase — 프로젝트/리전 결정, DDL·트리거·RLS·RPC 마이그레이션(DB_SCHEMA §7), 환경변수
- [ ] 4.3 Auth — Sign in with Apple + Google, 세션 자동 갱신(강제 로그아웃 없음)
- [ ] 4.4 동기화 — push(`sync_upsert`), pull(`server_seq` cursor), `mergeRow` LWW, med_logs 슬롯 중복 정리, Realtime 트리거
  - ✅ 테스트: LWW·동률·tombstone·슬롯 중복
- [ ] 4.5 로컬→클라우드 무손실 마이그레이션 — 배치·재개 가능·행 수 검증
  - ✅ 테스트: 2회 실행 시 서버 행 수 동일, 중단 후 재개
- [ ] 4.6 가족 공유 — 그룹 생성, 6자리 초대 코드/딥링크, `join_group` RPC, 닉네임, 실시간 반영
- [ ] 4.7 RevenueCat — 상품/entitlement `pro`, Paywall(복원·약관·개인정보), `entitlements.ts` 실연결
- [ ] 4.8 계정 삭제 — Edge Function `delete-account`, 클라이언트 흐름, 웹 삭제 요청 페이지
  - ✅ AC-C3
- [ ] 4.9 스토어 준비 — STORE_COMPLIANCE §11 체크리스트 전체, 메타데이터 ko/en, 심사 노트
- [ ] 4.10 Phase 4 보고 및 최종 승인
