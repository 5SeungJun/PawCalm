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
