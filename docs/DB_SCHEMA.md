# PawCalm — DB 스키마 (DB_SCHEMA)

> 버전 0.1 · 2026-12-03 · 로컬: `expo-sqlite` + `drizzle-orm` · 서버(Phase 4): Supabase Postgres
> 관련: [ARCHITECTURE §10](./ARCHITECTURE.md#10-동기화--계정-phase-4-pro-전용) · 영구 룰 R4

---

## 1. 공통 규칙

| 규칙 | 내용 |
|---|---|
| PK | `id TEXT`(로컬) / `uuid`(서버), **클라이언트에서 생성한 UUIDv4**(`Crypto.randomUUID()`). auto-increment 금지 |
| 시각 | ISO-8601 UTC 문자열, 밀리초 + `Z`(예: `2026-12-03T11:04:00.000Z`). 서버는 `timestamptz`. 문자열 비교 = 시간 비교 |
| 동기화 공통 컬럼 | `created_at`, `updated_at`, `deleted_at`(nullable, soft delete), `is_synced`(로컬 전용 의미: 서버 반영 여부) |
| 쓰기 규칙 | 모든 insert/update는 `updated_at = now`, `is_synced = false`. 삭제는 `deleted_at = now`(+ updated_at 갱신) |
| 조회 규칙 | 기본 조회는 `deleted_at IS NULL` 필터를 repository에서 강제 |
| Boolean | SQLite `INTEGER 0/1`(Drizzle `mode: 'boolean'`) ↔ Postgres `boolean` |
| JSON | SQLite `TEXT`(JSON 문자열) ↔ Postgres `jsonb` |
| Enum | 고정 영문 키 문자열 + `CHECK` 제약. 화면 표시용 문자열은 저장하지 않는다 |
| 서버 전용 컬럼 | `owner_user_id`(`pets`·`care_groups`), `server_updated_at`(§8) — 로컬 스키마에는 없음 |

### 명세 대비 보강 및 경량화 사항 (Phase 0 아키텍트 리뷰 확정)
1. 모든 동기화 테이블(`pets`, `srr_records`, `medications`, `med_logs` — 총 4개)에 `created_at`, `updated_at`, `deleted_at`, `is_synced`를 통일 적용.
2. **과잉 설계 제거 (`medication_events` 통합):** 별도 이벤트 테이블 대신 **`medications.change_history` JSON 배열 컬럼**에 약 등록·용량 변경·중단 스냅샷을 누적하고, `srr_records.context_tags`의 `'med_change'`와 병합해 그래프·PDF 마커를 렌더링한다.
3. **`med_logs.scheduled_slot` 추가** — 가족이 같은 회차를 중복 체크한 것을 감지·병합.
4. `srr_records.source` 추가(`tap | manual | csv`). 수동 입력·CSV 행은 `tap_count`·`duration_sec`을 null로 둘 수 있다.
5. `pets.memorial_at` 추가 — 무지개다리 모드 전환 시각(추억 화면 표시용).
6. **동기화 단순화 & 누락 차단:** 전역 시퀀스(`server_seq`) 대신 `server_updated_at` + 신규 공유 `pet_id` 1회 전체 Pull을 사용해 가족 그룹 합류 시 과거 데이터 누락을 원천 방지.

---

## 2. ERD

```mermaid
erDiagram
  care_groups ||--o{ care_members : "has"
  care_groups ||--o{ pets : "shares"
  pets ||--o{ srr_records : "measured"
  pets ||--o{ medications : "takes"
  medications ||--o{ med_logs : "doses"
  pets ||--o{ med_logs : "doses"

  pets {
    uuid id PK
    uuid group_id FK "nullable"
    text name
    text species "dog or cat"
    int alert_threshold_bpm "default 30"
    bool is_memorial
    text memorial_at "nullable"
  }
  srr_records {
    uuid id PK
    uuid pet_id FK
    int bpm
    int duration_sec "15, 30, 60 or null"
    int tap_count "nullable"
    text source "tap, manual, csv"
    text context_tags "JSON array"
    text memo
    text measured_by_name
    text measured_at
  }
  medications {
    uuid id PK
    uuid pet_id FK
    text name
    text dosage
    text schedule_times "JSON HH:mm array"
    text change_history "JSON snapshot array"
    bool is_active
  }
  med_logs {
    uuid id PK
    uuid medication_id FK
    uuid pet_id FK
    text scheduled_slot "nullable"
    text taken_at
    text checked_by_name
  }
  care_groups {
    uuid id PK
    text invite_code "6 chars, unique"
    uuid owner_user_id
    text name
  }
  care_members {
    uuid id PK
    uuid group_id FK
    uuid user_id
    text role "owner or member"
    text nickname
  }
```

(모든 동기화 테이블은 위 다이어그램에서 생략한 `created_at`, `updated_at`, `deleted_at`, `is_synced`를 공통으로 가진다.)

---

## 3. 로컬 테이블 정의 (SQLite / Drizzle — 4개 테이블)

### 3.1 `pets`
| 컬럼 | 타입 | Null | 기본값 | 설명 |
|---|---|---|---|---|
| id | TEXT PK | N | — | UUIDv4 |
| group_id | TEXT | Y | null | 케어 그룹(Pro) |
| name | TEXT | N | — | 1~20자 |
| species | TEXT | N | — | `CHECK (species IN ('dog','cat'))` |
| alert_threshold_bpm | INTEGER | N | 30 | `CHECK (10 <= v <= 80)` |
| is_memorial | INTEGER(bool) | N | 0 | 무지개다리 모드 |
| memorial_at | TEXT | Y | null | 전환 시각 |
| created_at / updated_at | TEXT | N | — | ISO UTC |
| deleted_at | TEXT | Y | null | soft delete |
| is_synced | INTEGER(bool) | N | 0 | |

### 3.2 `srr_records`
| 컬럼 | 타입 | Null | 기본값 | 설명 |
|---|---|---|---|---|
| id | TEXT PK | N | — | UUIDv4 |
| pet_id | TEXT FK→pets | N | — | |
| bpm | INTEGER | N | — | `CHECK (1 <= bpm <= 200)` |
| duration_sec | INTEGER | Y | — | `CHECK (duration_sec IN (15,30,60))`, source≠tap이면 null 허용 |
| tap_count | INTEGER | Y | — | source=tap이면 필수 |
| source | TEXT | N | `'tap'` | `tap \| manual \| csv` |
| context_tags | TEXT(JSON) | N | `'[]'` | 고정 키 배열: `deep_sleep, light_sleep, hot_room, med_change, cough` |
| memo | TEXT | Y | null | ≤ 100자 |
| measured_by_name | TEXT | Y | null | 측정자 표시 이름 |
| measured_at | TEXT | N | — | ISO UTC |
| created_at / updated_at / deleted_at / is_synced | | | | 공통 |
| **인덱스** | `idx_srr_pet_measured (pet_id, measured_at)` | | | 기간 조회 |

### 3.3 `medications`
| 컬럼 | 타입 | Null | 기본값 | 설명 |
|---|---|---|---|---|
| id | TEXT PK | N | — | |
| pet_id | TEXT FK→pets | N | — | |
| name | TEXT | N | — | 약 이름(자유 입력) |
| dosage | TEXT | Y | null | 자유 텍스트(예: "2.5mg 1/2정") |
| schedule_times | TEXT(JSON) | N | `'[]'` | `["08:00","20:00"]` 로컬 벽시계 시각 |
| change_history | TEXT(JSON) | N | `'[]'` | `MedicationChangeEntry[]` (`{ at, type: 'start'\|'dose_change'\|'stop', label }`) — 차트·PDF 주석 원천 |
| is_active | INTEGER(bool) | N | 1 | |
| 공통 컬럼 | | | | |
| **인덱스** | `idx_meds_pet (pet_id)` | | | |

자동 스냅샷 규칙: 약 등록 시 `start` / `dosage` 또는 `schedule_times` 수정 시 `dose_change`(예: `"Pimobendan 1.25mg → 2.5mg"`) / 중단·삭제·무지개다리 전환 시 `stop` 항목을 `change_history` 배열 끝에 추가한다. 호흡수 측정 시 사용자가 선택한 `srr_records.context_tags`의 `'med_change'` 기록과 합쳐서 차트 수직 마커를 구성한다.

### 3.4 `med_logs`
| 컬럼 | 타입 | Null | 기본값 | 설명 |
|---|---|---|---|---|
| id | TEXT PK | N | — | |
| medication_id | TEXT FK→medications | N | — | |
| pet_id | TEXT FK→pets | N | — | 조회·RLS 편의를 위한 비정규화 |
| scheduled_slot | TEXT | Y | null | 로컬 날짜+시각 `YYYY-MM-DDTHH:mm`(예: `2026-12-03T08:00`). 수동 기록이면 null |
| taken_at | TEXT | N | — | ISO UTC |
| checked_by_name | TEXT | Y | null | |
| 공통 컬럼 | | | | |
| **인덱스** | `idx_medlogs_slot (medication_id, scheduled_slot)` | | | 중복 감지 |

### 3.5 Drizzle 스키마 예시

```ts
// src/db/schema.ts (발췌)
import { sqliteTable, text, integer, index, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export type ContextTag = 'deep_sleep' | 'light_sleep' | 'hot_room' | 'med_change' | 'cough';
export interface MedicationChangeEntry {
  at: string; // ISO UTC
  type: 'start' | 'dose_change' | 'stop';
  label: string;
}

const syncColumns = {
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  isSynced: integer('is_synced', { mode: 'boolean' }).notNull().default(false),
};

export const pets = sqliteTable('pets', {
  id: text('id').primaryKey(),
  groupId: text('group_id'),
  name: text('name').notNull(),
  species: text('species', { enum: ['dog', 'cat'] }).notNull(),
  alertThresholdBpm: integer('alert_threshold_bpm').notNull().default(30),
  isMemorial: integer('is_memorial', { mode: 'boolean' }).notNull().default(false),
  memorialAt: text('memorial_at'),
  ...syncColumns,
}, (t) => [
  check('pets_species_chk', sql`${t.species} in ('dog','cat')`),
  check('pets_threshold_chk', sql`${t.alertThresholdBpm} between 10 and 80`),
]);

export const srrRecords = sqliteTable('srr_records', {
  id: text('id').primaryKey(),
  petId: text('pet_id').notNull().references(() => pets.id),
  bpm: integer('bpm').notNull(),
  durationSec: integer('duration_sec'),
  tapCount: integer('tap_count'),
  source: text('source', { enum: ['tap', 'manual', 'csv'] }).notNull().default('tap'),
  contextTags: text('context_tags', { mode: 'json' }).$type<ContextTag[]>().notNull().default(sql`'[]'`),
  memo: text('memo'),
  measuredByName: text('measured_by_name'),
  measuredAt: text('measured_at').notNull(),
  ...syncColumns,
}, (t) => [
  index('idx_srr_pet_measured').on(t.petId, t.measuredAt),
  check('srr_duration_chk', sql`${t.durationSec} is null or ${t.durationSec} in (15,30,60)`),
  check('srr_bpm_chk', sql`${t.bpm} between 1 and 200`),
]);

export const medications = sqliteTable('medications', {
  id: text('id').primaryKey(),
  petId: text('pet_id').notNull().references(() => pets.id),
  name: text('name').notNull(),
  dosage: text('dosage'),
  scheduleTimes: text('schedule_times', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  changeHistory: text('change_history', { mode: 'json' }).$type<MedicationChangeEntry[]>().notNull().default(sql`'[]'`),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  ...syncColumns,
}, (t) => [
  index('idx_meds_pet').on(t.petId),
]);
```

---

## 4. 로컬 기기 설정 (`useAppPrefsStore` + `expo-sqlite/kv-store`)

`zustand/middleware`의 `persist`가 단일 JSON 키(`pawcalm:prefs`)로 `expo-sqlite/kv-store`에 영속화한다(기기별 설정이므로 클라우드 동기화 대상 아님).

| 필드 | 타입 | 설명 |
|---|---|---|
| `onboardingCompleted` | `boolean` | 온보딩 완료 여부 |
| `activePetId` | `string \| null` | 홈 펫 스위처 선택 |
| `displayName` | `string` | 측정자 / 체크자 이름 기본값 |
| `defaultDuration` | `15 \| 30 \| 60` | 마지막 측정 시간 모드(초기값 `30`) |
| `localeOverride` | `'ko' \| 'en' \| ''` | 빈 값이면 시스템 언어 |
| `pdfFreeUsed` | `boolean` | 무료 PDF 1회 소진 여부 |
| `pulledAtByPet` | `Record<string, string>` | Phase 4 펫별 마지막 서버 증분 Pull 시각(ISO UTC) |
| `devProOverride` | `boolean` | `__DEV__` 빌드 전용 Pro 토글 |

---

## 5. 마이그레이션 정책 & 비상 백업 탈출구 (업데이트 시 데이터 유실 0)

1. 스키마는 `src/db/schema.ts` 하나뿐이다 → `npx drizzle-kit generate`로 `src/db/migrations/*.sql` + `migrations.js`를 만든다.
2. 앱 시작 시 `useMigrations(db, migrations)`. 끝나기 전에는 스플래시를 유지한다.
3. **비상 Raw SQLite CSV 탈출구(`fallbackExportCsv`):** 만약 예상치 못한 기기 이슈로 `useMigrations`가 실패했을 때 Drizzle ORM 쿼리는 스키마 불일치로 실패할 수 있으므로, **Drizzle을 거치지 않고 Raw `expo-sqlite` 핸들의 `getAllSync('SELECT * FROM srr_records')`**(컬럼 존재 여부 동적 매핑)로 직접 CSV를 추출·공유할 수 있는 버튼을 오류 화면에 제공한다.
4. **추가만 허용(additive-only):** 새 테이블·새 nullable(또는 기본값 있는) 컬럼·인덱스만 추가한다. 컬럼 삭제·이름 변경·타입 변경은 금지한다.
5. 출시된 마이그레이션 파일은 절대 수정하지 않는다(`.gitattributes` LF 강제로 Windows CRLF 해시 변조 방지).
6. 테스트: 이전 버전 스키마 DB 픽스처에 최신 마이그레이션을 적용해 기존 행 수가 유지되는지 검증한다(Phase 2~).

`drizzle.config.ts`:
```ts
import type { Config } from 'drizzle-kit';
export default { schema: './src/db/schema.ts', out: './src/db/migrations', dialect: 'sqlite', driver: 'expo' } satisfies Config;
```

---

## 6. CSV 입출력 포맷 (Cardalis · 외부 엑셀 호환 포함)

- 인코딩: **UTF-8 + BOM(`\uFEFF`)**, 줄바꿈 CRLF(Excel 호환), 구분자 `,`, RFC 4180 따옴표 이스케이프.
- 범위(MVP): `srr_records`(선택한 펫, 삭제되지 않은 행). 파일명 `pawcalm_<petName>_<YYYYMMDD>.csv`.
- 내보내기 헤더는 현재 언어의 i18n 라벨을 쓴다.

| key | ko 내보내기 헤더 | en 내보내기 헤더 | 가져오기 시 자동 인식하는 외부 별칭(대소문자·공백 무시) | 형식 |
|---|---|---|---|---|
| `id` | ID | ID | `id`, `uuid`, `record_id` | UUID(선택) |
| `measured_at_local` | 측정 일시 | Measured at | `date`, `datetime`, `time`, `timestamp`, `recorded_at`, `날짜`, `일시`, `측정일`, `측정일시`, `기록일시` | `YYYY-MM-DD HH:mm`, `YYYY.MM.DD`, `YYYY/MM/DD` 등 |
| `measured_at_utc` | 측정 일시(UTC) | Measured at (UTC) | `measured_at_utc`, `utc` | ISO UTC |
| `bpm` | 호흡수(BPM) | Breaths/min | `bpm`, `srr`, `rr`, `rate`, `respiratory_rate`, `breathing_rate`, `count`, `호흡수`, `수면호흡수`, `분당호흡수` | 정수(1~200) |
| `duration_sec` | 측정 시간(초) | Duration (s) | `duration`, `duration_sec`, `seconds`, `측정시간` | 15/30/60/빈칸 |
| `tap_count` | 탭 수 | Taps | `taps`, `tap_count`, `탭수` | 정수/빈칸 |
| `context_tags` | 태그 | Tags | `tags`, `context_tags`, `태그`, `상태` | `; ` 구분 라벨/키 |
| `memo` | 메모 | Memo | `memo`, `note`, `notes`, `comment`, `remarks`, `메모`, `비고`, `특이사항` | 텍스트(≤100자 절삭) |
| `measured_by` | 측정자 | Measured by | `measured_by`, `author`, `user`, `측정자`, `기록자` | 텍스트 |
| `pet_name` | 반려동물 | Pet | `pet`, `pet_name`, `name`, `반려동물`, `이름` | 참고용 |

**가져오기 규칙**
1. BOM 제거 → 헤더 정규화(소문자·특수문자 제거 후 위 별칭 사전 매핑) → 필수 컬럼(`bpm` + 시각 컬럼 1개 이상) 확인.
2. 대상 펫은 가져오기 화면에서 사용자가 선택한다.
3. 시각 파싱: `measured_at_utc` 우선, 없으면 로컬 날짜 문자열(`YYYY-MM-DD`, `YYYY.MM.DD`, `YYYY/MM/DD` + 시각 생략 시 `00:00`)을 기기 시간대로 해석해 ISO UTC로 변환.
4. **중복 제거:** `id`가 로컬에 이미 있으면 skip / `id`가 없으면 `(pet_id, measured_at 분 단위, bpm)`이 같은 기존 행이 있으면 skip / 나머지는 새 UUIDv4로 insert(`source='csv'`).
5. 결과 요약: "추가 N건 · 중복 건너뜀 M건 · 오류 K건(행 번호)". 같은 파일을 두 번 가져와도 100% 멱등(AC-HI3).

---

## 7. Supabase 스키마 & RLS (Phase 4)

```sql
-- 공통: 서버 반영 시각 자동 갱신 트리거 (클라이언트 시계 오차와 무관한 증분 Pull 기준)
create or replace function public.bump_server_updated_at() returns trigger language plpgsql as $$
begin new.server_updated_at := now(); return new; end $$;

create table public.care_groups (
  id uuid primary key,
  invite_code char(6) not null unique,          -- [A-HJ-NP-Z2-9]{6}
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);

create table public.care_members (
  id uuid primary key,
  group_id uuid not null references public.care_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','member')),
  nickname text not null,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_updated_at timestamptz not null default now(),
  unique (group_id, user_id)
);

-- 주의: 계정 삭제(delete-account Edge Function) 시 그룹에 남은 멤버가 있으면
-- care_groups.owner_user_id 와 해당 그룹 pets.owner_user_id 를 먼저 다음 멤버로 이전한 뒤
-- auth.users 삭제를 실행해 가족 공동 데이터가 cascade 로 증발하지 않게 보호한다.
create table public.pets (
  id uuid primary key,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid references public.care_groups(id) on delete set null,
  name text not null,
  species text not null check (species in ('dog','cat')),
  alert_threshold_bpm int not null default 30,
  is_memorial boolean not null default false,
  memorial_at timestamptz,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);

create table public.srr_records (
  id uuid primary key,
  pet_id uuid not null references public.pets(id) on delete cascade,
  bpm int not null, duration_sec int check (duration_sec in (15,30,60)), tap_count int,
  source text not null default 'tap', context_tags jsonb not null default '[]',
  memo text, measured_by_name text, measured_at timestamptz not null,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);

create table public.medications (
  id uuid primary key,
  pet_id uuid not null references public.pets(id) on delete cascade,
  name text not null, dosage text,
  schedule_times jsonb not null default '[]',
  change_history jsonb not null default '[]',
  is_active boolean not null default true,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);

create table public.med_logs (
  id uuid primary key,
  medication_id uuid not null references public.medications(id) on delete cascade,
  pet_id uuid not null references public.pets(id) on delete cascade,
  scheduled_slot text, taken_at timestamptz not null, checked_by_name text,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_updated_at timestamptz not null default now()
);

-- 모든 동기화 테이블에 server_updated_at 트리거 및 인덱스 생성
create trigger trg_touch_pets before insert or update on public.pets
  for each row execute function public.bump_server_updated_at();
-- (srr_records, medications, med_logs, care_groups, care_members 동일)
create index on public.srr_records (pet_id, server_updated_at);
create index on public.medications (pet_id, server_updated_at);
create index on public.med_logs (pet_id, server_updated_at);
```

**RLS 헬퍼 & 정책 (생성·수정 누락 방지)**
```sql
create or replace function public.is_group_member(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from care_members m
                 where m.group_id = g and m.user_id = auth.uid() and m.deleted_at is null);
$$;

create or replace function public.can_access_pet(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pets x where x.id = p
                 and (x.owner_user_id = auth.uid() or (x.group_id is not null and is_group_member(x.group_id))));
$$;

alter table public.pets enable row level security;
create policy pets_select on public.pets for select
  using (owner_user_id = auth.uid() or (group_id is not null and is_group_member(group_id)));
create policy pets_insert on public.pets for insert
  with check (owner_user_id = auth.uid());
create policy pets_update on public.pets for update
  using (owner_user_id = auth.uid() or (group_id is not null and is_group_member(group_id)));

alter table public.srr_records enable row level security;
create policy srr_rw on public.srr_records for all
  using (can_access_pet(pet_id)) with check (can_access_pet(pet_id));
-- medications / med_logs 도 동일하게 can_access_pet(pet_id) 적용

alter table public.care_groups enable row level security;
create policy groups_select on public.care_groups for select using (owner_user_id = auth.uid() or is_group_member(id));
create policy groups_insert on public.care_groups for insert with check (owner_user_id = auth.uid());
create policy groups_update on public.care_groups for update using (owner_user_id = auth.uid());

alter table public.care_members enable row level security;
create policy members_select on public.care_members for select using (is_group_member(group_id));
create policy members_insert_owner on public.care_members for insert
  with check (user_id = auth.uid() and exists (select 1 from care_groups g where g.id = group_id and g.owner_user_id = auth.uid()));
create policy members_update_self on public.care_members for update using (user_id = auth.uid());
```

**RPC**
- `join_group(code text, nickname text) returns uuid` — `security definer`. 초대 코드로 그룹을 찾아 `care_members`에 현재 `auth.uid()`를 추가/복구하고 `group_id`를 반환한다.
- `sync_push(payload jsonb)` — `security invoker`(RLS 적용). 로컬 행에는 없는 `pets.owner_user_id`를 신규 insert 시 `auth.uid()`로 채우고, 모든 테이블을 `ON CONFLICT (id) DO UPDATE ... WHERE excluded.updated_at > t.updated_at`(LWW)로 일괄 반영한다.
- Edge Function `delete-account` — 가족 공유 펫 소유권 이전 + 개인 데이터 삭제 + Apple 토큰 폐기 + RevenueCat/Auth 삭제([STORE_COMPLIANCE §7](./STORE_COMPLIANCE.md#7-계정-삭제-명세)).

---

## 8. 동기화 메타데이터 요약

| 항목 | 위치 | 용도 |
|---|---|---|
| `updated_at`(클라이언트 시각) | 로컬 + 서버 | **LWW 충돌 판정**(동률이면 `id` 사전순) |
| `is_synced` | 로컬 | Push 대상 선별 |
| `server_updated_at`(서버 시각) | 서버 | **펫 단위 증분 Pull 기준**(`lastPulledAt - 10s` 안전 오버랩으로 시계 오차 무력화) |
| `pulledAtByPet` | 로컬 `useAppPrefsStore` | `petId`별 마지막 서버 Pull 시각. 키가 없는 신규 공유 펫은 `epoch 0`부터 전체 Pull 수행 |
