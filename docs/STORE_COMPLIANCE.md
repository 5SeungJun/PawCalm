# PawCalm — 스토어 심사 & 법적 안전장치 (STORE_COMPLIANCE)

> 버전 0.1 · 2026-12-03 · 영구 룰 R3와 함께 적용
> ⚠️ 이 문서는 개발 가이드이며 법률 자문이 아니다. 출시 전 최신 가이드라인 원문과 필요 시 전문가 검토로 재확인한다.

---

## 1. 목적과 적용 범위

PawCalm은 보호자가 **직접 센 호흡 횟수를 기록·정리하는 도구**이며, 의료기기나 진단 서비스가 아니다. 앱의 모든 표면(UI, 알림, PDF, CSV, 스토어 메타데이터, 스크린샷, 심사 노트)에 이 포지셔닝을 일관되게 적용한다.

---

## 2. 의료 문구 가이드

### 2.1 금지 표현 (UI · 알림 · PDF · CSV · 스토어 문구 전체)

<!-- forbidden-list:start -->
| 언어 | 금지 표현(예시, 변형 포함) |
|---|---|
| ko | 폐수종, 심부전, 악화, 위험, 진단, 응급, 즉시 내원, 병원에 가야, 치료, 처방, 생명이 위태 |
| en | pulmonary edema, heart failure, worsening, danger, dangerous, diagnosis, diagnose, emergency, go to the hospital immediately, treatment, prescribe, life-threatening |
<!-- forbidden-list:end -->

- 금지 목록은 단일 상수 파일(`src/i18n/forbiddenWords.ts`, `00-non-negotiables.md` R3와 100% 동일)로 관리하며 `src/i18n/locales/*.json` 전체 값에 대한 Jest 테스트로 강제한다(Phase 1). 면책 문구 키에서도 위 금지 어휘 대신 중립 표현("의료기기 아님", "수의학적 판단을 대신하지 않음")만 사용해 부분 문자열 오탐을 원천 방지한다.
- 질환 약어(MVD, HCM 등)는 **스토어 설명의 대상 사용자 소개** 수준으로만 쓰고, 앱 안의 비교·안내 문구에는 쓰지 않는다.

### 2.2 허용 템플릿 (i18n 원문)

| 키 | ko | en |
|---|---|---|
| `measure.breathHint` | 가슴이 한 번 오르내릴 때마다 1회 탭하세요. | Tap once per full rise and fall of the chest. |
| `result.withinThreshold` | 설정한 기준치({{threshold}} BPM) 이내입니다. | This is within your set threshold ({{threshold}} BPM). |
| `result.aboveThreshold` | 설정한 기준치({{threshold}} BPM)를 초과했습니다. 10분 뒤 안정 상태에서 재측정하거나 담당 수의사 문의를 고려해 보세요. | This is above your set threshold ({{threshold}} BPM). Consider re-measuring after 10 minutes of rest, or consulting your veterinarian. |
| `result.retry30s` | 30초 모드로 다시 측정 | Re-measure with 30s mode |
| `onboarding.thresholdHint` | 기준치는 담당 수의사와 상의해 정하세요. | Please set the threshold together with your veterinarian. |
| `home.aboveCount` | 최근 7일 중 기준치 초과 {{count}}회 | {{count}} readings above threshold in the last 7 days |
| `notif.medBody` | {{medName}} {{dosage}} 복용 시간이에요. | Time for {{medName}} {{dosage}}. |
| `legal.referenceSource` | 참고 문헌: ACVIM 합의 가이드라인(안정·수면 시 호흡수 분당 30회 미만 기준 참고, 개별 기준치는 담당 수의사와 상의) | Reference: ACVIM Consensus Guidelines (sleeping respiratory rate < 30 breaths/min reference; confirm your pet's threshold with your veterinarian) |

원칙: **사실(측정값 vs 사용자가 정한 기준치) + 선택 가능한 일반 행동(재측정, 수의사 문의 고려) + 공인 학술 참고 문헌 출처**만 전달한다. 명령형·긴급성·질병 단정 표현은 쓰지 않는다.

---

## 3. 의료 면책 문구 & 학술 출처 (Disclaimer & Citation)

설정 > 법적 고지, 측정 결과 카드 하단 안내, PDF 하단, 스토어 설명 하단에 넣는다.
Apple Guideline 1.4.1(건강·수의학 수치 출처 명시 의무) 준수를 위해 기본 기준치(`30 BPM`)의 학술 출처 링크(예: *ACVIM Consensus Guidelines for MMVD in Dogs*, Journal of Veterinary Internal Medicine 공개 원문 DOI 링크)를 함께 제공한다.

- **ko:** "PawCalm은 보호자가 직접 센 호흡수를 기록하고 정리하는 도구이며, 의료기기가 아니고 수의학적 판단을 대신하지 않습니다. 반려동물의 건강 상태와 기준치는 반드시 담당 수의사와 상의하세요."
- **en:** "PawCalm is a tool for recording and organizing breathing counts you take yourself. It is not a medical device and does not replace veterinary judgment. Always consult your veterinarian about your pet's health and threshold."

PDF용 축약형(1줄):
- ko: "보호자 직접 측정 기록 · 의료기기 아님 · 참고: ACVIM Guidelines · 해석은 담당 수의사와 상의하세요"
- en: "Owner-recorded counts · Not a medical device · Ref: ACVIM Guidelines · Please review with your veterinarian"

---

## 4. Apple App Store 체크리스트

| 가이드라인 | 요구 | PawCalm 대응 | Phase |
|---|---|---|---|
| **1.4.1** Physical Harm & Citations | 부정확한 건강 주장 금지 및 기준치 학술 출처 명시 | 수동 카운터 명시, 금지 문구 테스트, 면책 고지 + **ACVIM 가이드라인 참고 문헌 링크(`legal.referenceSource`)** | 1~3 |
| 2.1 App Completeness | 심사 중 모든 기능 접근 가능 | 심사용 데모 계정 + 샌드박스 구매 안내(§10) | 4 |
| **2.5.9** | 볼륨 버튼 등 표준 스위치 기능 변경 금지 | **볼륨 버튼 카운팅 미구현**(룰 R3) | 전체 |
| 3.1.1 / 3.1.2 | 디지털 기능은 IAP, 구독 조건·EULA 명시 | RevenueCat(StoreKit), Paywall에 가격·기간·자동 갱신·복원·이용약관(표준 EULA)·개인정보 링크 | 4 |
| 4.8 Login Services | 서드파티 소셜 로그인이 있으면 동등한 개인정보 보호 로그인도 제공 | **Sign in with Apple** 함께 제공 | 4 |
| 5.1.1(i) | 개인정보처리방침 링크 | App Store Connect + 앱 설정 화면 | 4 |
| 5.1.1(ii) | 데이터 수집 시 동의 | 무료: 서버 수집 없음 / Pro: 로그인 시 고지 | 4 |
| **5.1.1(v)** | 계정 삭제 및 **Sign in with Apple 토큰 폐기** | **설정 → 원탭 계정 삭제 + `appleid.apple.com/auth/revoke` 호출**(§7) | 4 |
| 5.1.2 | 데이터 사용·공유 제한 | 분석·광고 SDK 미사용, 제3자 판매 없음 | 전체 |
| Privacy Manifest | 필요한 이유 API(Required Reason API) 선언 | Expo SDK 모듈 manifest + `app.config.ts` `ios.privacyManifests` 점검 | 4 |
| 첫 실행 경험 | 불필요한 강제 로그인 지양 | Zero-Login(R1) | 1 |

---

## 5. Paywall · 구독 · 로그인 귀속 정책

- **첫 실행·온보딩·측정 흐름에서는 Paywall과 로그인 요청을 절대 노출하지 않는다**(R1).
- Paywall은 사용자가 Pro 기능을 직접 탭했을 때만 시트로 띄운다(PRD §7 노출 지점).
- Paywall 필수 요소: 상품명, 가격(현지 통화, StoreKit/Play 조회), 결제 주기, 자동 갱신 안내, 무료 체험 조건(있다면), **구매 복원** 버튼, 이용약관(Apple 표준 EULA 포함)·개인정보처리방침 링크, 닫기 버튼.
- **익명 구매 → 계정 로그인 귀속 규칙:**
  1. 반려동물 다중 등록·무제한 알람·무제한 PDF는 로그인 없이도(RevenueCat 익명 App User ID) 즉시 구매·사용할 수 있으며, 기기 변경/재설치 시 `[구매 복원]`(`Purchases.restorePurchases()`)으로 복구된다.
  2. 가족 공유·클라우드 백업을 켤 때 Apple/Google 로그인을 완료하면 `Purchases.logIn(supabaseUserId)`를 호출해 익명 구독 권한을 해당 계정으로 자동 이전(RevenueCat Transfer behavior: *Transfer to new App User ID* 기본값 확인)한다.
  3. 이미 다른 구독 이력이 있는 계정으로 로그인할 경우에도 활성 구독이 유지되도록 `customerInfo`를 재동기화한다.
- 30일 자동 로그아웃 같은 강제 세션 만료는 두지 않는다. Supabase 세션은 refresh token으로 자동 갱신한다.

---

## 6. Google Play 체크리스트

| 정책 | 요구 | PawCalm 대응 | Phase |
|---|---|---|---|
| Health apps 신고 | Play Console의 건강 앱 신고서 작성 | "반려동물 건강 기록(사용자 입력)", 의료기기 아님으로 신고 | 출시 |
| 데이터 보안 섹션 | 수집·공유 데이터 신고 | §9 초안 | 출시 |
| **계정 삭제** | 앱 안 삭제 경로 + **웹에서 삭제를 요청할 수 있는 URL** | 앱 설정 원탭 삭제 + 정적 웹 페이지(GitHub Pages 등) `/delete-account` | 4 |
| 구독 정책 | 조건 명시, 취소 방법 안내 | Paywall + 설정 → 구독 관리 링크 | 4 |
| 알림 권한 | Android 13+ `POST_NOTIFICATIONS` 런타임 요청 | 첫 알람 등록 시에만 요청 | 3 |
| 정확한 알람 | `SCHEDULE_EXACT_ALARM`은 핵심 기능일 때만 | **요청하지 않음.** 일반 일일 반복 트리거 사용 | 3 |
| Target API | 최신 targetSdk 요구 | Expo SDK 기본값을 따름(EAS 빌드 시 확인) | 출시 |
| 볼륨 키 | (Play 정책상 금지는 아니지만) 플랫폼 일관성 | 미구현(Apple 기준을 공통 적용) | 전체 |

---

## 7. 계정 삭제 명세 (가족 공유 보호 & Apple 토큰 폐기 포함)

**진입:** 설정 → 계정 → [계정 및 서버 데이터 삭제] (로그인 상태에서만 보임)

**흐름**
1. 확인 시트 1회: 삭제 범위 안내(가족 공유 중인 반려동물 기록은 남은 가족 멤버에게 유지됨을 명시) + 체크박스 "이 기기의 로컬 기록도 함께 초기화"(기본 해제) + [삭제] 버튼.
2. Edge Function `delete-account` 호출(service role, 호출자 JWT 검증):
   1. **가족 공동 데이터 보호(우선 수행):** 호출자가 owner인 `care_groups`에 다른 활성 멤버가 존재하면, 가장 먼저 합류한 멤버에게 `care_groups.owner_user_id` **및 해당 그룹에 공유된 모든 `pets.owner_user_id`**를 먼저 이전한다(`ON DELETE CASCADE`로 가족의 공동 기록이 증발하지 않도록 차단).
   2. 다른 활성 멤버가 없는 빈 그룹과 호출자의 **비공유 개인 `pets`**(및 하위 레코드)를 hard delete하고, `care_members`에서 호출자 행을 삭제한다.
   3. **Sign in with Apple 토큰 폐기(Apple 5.1.1(v) 필수):** 호출자가 Apple 로그인을 연결한 경우, 로그인 시 서버 보안 테이블에 보관한 Apple refresh token(또는 삭제 직전 재인증 authorization code)과 Apple Client Secret JWT로 `POST https://appleid.apple.com/auth/revoke`를 호출해 연동을 폐기한다.
   4. RevenueCat REST API로 고객 레코드 삭제를 요청한다.
   5. `auth.admin.deleteUser(uid)`를 실행한다.
3. 클라이언트: 로그아웃, 로컬 `is_synced = false` 및 `group_id = null`로 초기화. 체크박스를 선택했으면 로컬 DB와 KV 설정을 모두 비운 뒤 온보딩으로 이동한다.
4. 완료 안내: "계정과 개인 서버 데이터가 삭제되었습니다. 스토어 정기 구독은 App Store/Google Play 구독 관리에서 별도로 해지해야 합니다."

**검증:** 삭제 후 service role로 조회했을 때 해당 uid 소유의 행이 0건이며(공유 펫은 남은 가족 멤버 소유로 정상 보존), 재로그인 시 Sign in with Apple 초기 동의 화면이 다시 표시되는지 E2E 확인(AC-C3).

**웹 삭제 요청 페이지(Google Play):** 정적 페이지에 앱 이름, 개발자명, 삭제 요청 방법(앱 내 경로 + 이메일 요청 양식), 삭제되는 데이터와 보존 기간(즉시 삭제, 백업은 최대 30일 후 소멸)을 적는다.

---

## 8. 무지개다리 모드 명세

| 항목 | 동작 |
|---|---|
| 진입 | 설정 → 반려동물 → [무지개다리 모드] → 2단계 확인(되돌릴 수 없음을 안내) |
| 알림 | 해당 펫의 **모든 예약 알림 즉시 영구 취소**. 이후 reconcile 대상에서도 제외 |
| 투약 | 해당 펫의 약을 모두 `is_active=false` + `medications.change_history`에 `stop` 스냅샷 추가 |
| 기록 | 읽기 전용 아카이브. 측정·수동 입력·투약 체크·편집 차단. 보기·CSV·PDF는 가능 |
| 홈 | CTA 대신 "추억 보기", 차분한 톤(밝은 강조색 없음) |
| 가족 공유 | 동기화로 다른 기기에도 `is_memorial`이 전파되고, 각 기기의 reconcile이 알림을 취소 |
| 문구 | 위로하는 중립 문구만 쓴다. 상업적 유도(Paywall 등)는 이 흐름에서 노출하지 않는다 |
| 무료 1마리 제한 | 무지개다리 펫은 활성 펫 수에서 제외 → 새 아이를 무료로 등록할 수 있다 |

---

## 9. 개인정보 신고 초안

### 9.1 무료(로컬) 사용
- 서버로 전송하는 데이터 없음. 분석·광고·크래시 SDK 없음(MVP).
- Apple 개인정보 라벨: Pro 기능이 앱 안에 있으므로 최종 라벨은 9.2를 포함해 신고한다.

### 9.2 Pro(클라우드) 사용 시 수집 항목

| 데이터 유형 | 항목 | 사용자 연결 | 추적 | 목적 |
|---|---|---|---|---|
| 연락처 정보 | 이메일(Apple/Google 로그인, Apple 이메일 가리기 허용) | 예 | 아니오 | 앱 기능(계정) |
| 식별자 | Supabase User ID, RevenueCat App User ID | 예 | 아니오 | 앱 기능 |
| 사용자 콘텐츠 | 반려동물 프로필, 호흡수 기록, 메모, 투약 기록, 닉네임 | 예 | 아니오 | 앱 기능(백업·가족 공유) |
| 구매 | 구독 상태 | 예 | 아니오 | 앱 기능 |

- 제3자 처리(수탁) 업체: Supabase(호스팅·DB·인증), RevenueCat(구독), Apple/Google(로그인·결제).
- **한국 개인정보보호법 대응:** 개인정보처리방침(한국어)에 수집 항목·목적·보유 기간, 처리 위탁, **국외 이전**(Supabase 리전, RevenueCat — 이전 국가, 항목, 시점, 방법), 파기 절차, 이용자 권리 행사 방법을 적는다.
- Supabase 리전: 한국 사용자 지연을 고려해 `ap-northeast-2`(서울) 또는 `ap-northeast-1`(도쿄)을 우선 검토한다(Phase 4 결정).

---

## 10. 심사 노트 템플릿 (App Review Notes)

```text
PawCalm is a manual breathing-count logger for pet owners. It does NOT use sensors,
does not provide medical judgments, and is not a medical device. Users tap the screen
once per breath while watching their sleeping pet; the app multiplies the count to
breaths/min and compares it ONLY with a threshold the user sets with their veterinarian
(referencing published ACVIM Consensus Guidelines linked in-app).

- No login is required for core features. Sign-in (Apple / Google) is optional and only
  used for Pro family sharing and cloud backup.
- Account deletion (including Apple token revocation): Settings > Account > Delete account.
- Volume buttons are NOT used.
- Demo account for Pro features: <email> / <password> (sandbox subscription active).
- Measurement screen and inline completion card are intentionally pure black / low-luminance
  dark for use in dark rooms without waking sleeping pets.
```

ko 버전은 Play Console 및 내부 기록용으로 함께 둔다.

---

## 11. 릴리스 전 컴플라이언스 체크리스트

- [ ] `ko.json` / `en.json` 단일 금지 문구(`forbiddenWords.ts`) 테스트 통과
- [ ] 결과 카드·법적 고지·PDF에 ACVIM 참고 문헌 출처 링크(`legal.referenceSource`) 표시 확인(Apple 1.4.1)
- [ ] PDF 샘플(ko/en) iOS·Android 실기기 육안 확인: 금지 표현 없음, 하단 면책 문구 비절단, A4 1페이지
- [ ] 측정 화면 → 인라인 결과 카드 전환 시 라이트 모드 OS에서도 흰색 플래시 0회 확인
- [ ] 알림 문구 ko/en 확인(중립)
- [ ] 첫 실행 → 측정 저장까지 로그인·결제·권한 팝업 0회(녹화 증빙)
- [ ] 볼륨 버튼 관련 코드/권한 없음(`rg -i "volume"` 확인)
- [ ] 무지개다리 모드: 예약 알림 0건 확인
- [ ] 계정 삭제 E2E: 개인 행 0건, 가족 공유 펫 소유권 승계 정상 보존, Sign in with Apple 토큰 폐기(`auth/revoke`) 동작, 웹 삭제 URL 등록(Play)
- [ ] Paywall: 가격·기간·자동 갱신·복원·약관(EULA)·개인정보 링크·닫기 및 익명 구매 후 로그인 귀속 확인
- [ ] Sign in with Apple 제공(Google 로그인이 있으므로)
- [ ] 개인정보처리방침(ko/en) URL, App Store 개인정보 라벨, Play 데이터 보안 섹션, Health apps 신고 완료
- [ ] 스토어 메타데이터 ko/en: 앱 이름·부제·설명·키워드·스크린샷(금지 표현 없음)
- [ ] 심사용 데모 계정 + 샌드박스 구독 준비
