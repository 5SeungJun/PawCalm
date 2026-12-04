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
| 서버 전용 컬럼 | `owner_user_id`, `server_seq`(§8) — 로컬 스키마에는 없음 |

### 명세 대비 보강 사항 (Phase 0 승인)
1. 모든 동기화 테이블에 `created_at` 추가(`srr_records`, `medications`, `med_logs`).
2. `pets`, `medications`, `medication_events`에도 `is_synced` 추가 → 모든 테이블이 같은 방식으로 동기화된다.
3. **`medication_events` 신설** — 그래프 약 변경 마커와 PDF 주석의 데이터 원천.
4. **`med_logs.scheduled_slot` 추가** — 가족이 같은 회차를 중복 체크한 것을 감지·병합.
5. `srr_records.source` 추가(`tap | manual | csv`). 수동 입력·CSV 행은 `tap_count`·`duration_sec`을 null로 둘 수 있다.
6. `pets.memorial_at` 추가 — 무지개다리 모드 전환 시각(추억 화면 표시용).

---

## 2. ERD

```mermaid
erDiagram
  care_groups ||--o{ care_members : "has"
  care_groups ||--o{ pets : "shares"
  pets ||--o{ srr_records : "measured"
  pets ||--o{ medications : "takes"
  pets ||--o{ medication_events : "timeline"
  medications ||--o{ medication_events : "changes"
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
    bool is_active
  }
  medication_events {
    uuid id PK
    uuid pet_id FK
    uuid medication_id FK "nullable"
    text event_type "start, dose_change, stop, manual"
    text label
    text occurred_at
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

## 3. 로컬 테이블 정의 (SQLite / Drizzle)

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
| is_active | INTEGER(bool) | N | 1 | |
| 공통 컬럼 | | | | |
| **인덱스** | `idx_meds_pet (pet_id)` | | | |

### 3.4 `medication_events` (신설)
| 컬럼 | 타입 | Null | 기본값 | 설명 |
|---|---|---|---|---|
| id | TEXT PK | N | — | |
| pet_id | TEXT FK→pets | N | — | |
| medication_id | TEXT FK→medications | Y | null | `manual` 이벤트는 null 가능 |
| event_type | TEXT | N | — | `start \| dose_change \| stop \| manual` |
| label | TEXT | N | — | 당시 스냅샷(예: "Pimobendan 2.5mg → 5mg"). 약 이름이 나중에 바뀌어도 기록 보존 |
| note | TEXT | Y | null | |
| occurred_at | TEXT | N | — | ISO UTC (차트 x좌표) |
| 공통 컬럼 | | | | |
| **인덱스** | `idx_medev_pet_time (pet_id, occurred_at)` | | | |

자동 생성 규칙: 약 등록 → `start` / `dosage` 또는 `schedule_times` 변경 → `dose_change` / `is_active=false` 또는 삭제 또는 무지개다리 → `stop`. 사용자는 히스토리 화면에서 `manual` 이벤트(예: "식이 변경")를 추가할 수 있다.

### 3.5 `med_logs`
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

### 3.6 Drizzle 스키마 예시

```ts
// src/db/schema.ts (발췌)
import { sqliteTable, text, integer, index, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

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

export type ContextTag = 'deep_sleep' | 'light_sleep' | 'hot_room' | 'med_change' | 'cough';
```

---

## 4. 로컬 KV 설정 (`expo-sqlite/kv-store`)

| 키 | 타입 | 설명 |
|---|---|---|
| `onboarding_completed` | `'true'` | 온보딩 완료 여부 |
| `active_pet_id` | uuid | 홈 펫 스위처 선택 |
| `display_name` | string | 측정자 / 체크자 이름 기본값 |
| `default_duration` | `'15'\|'30'\|'60'` | 마지막 측정 시간 모드 |
| `locale_override` | `'ko'\|'en'\|''` | 빈 값이면 시스템 언어 |
| `pdf_free_used` | `'true'` | 무료 PDF 1회 소진 |
| `sync_cursor:<table>` | bigint 문자열 | Phase 4 pull cursor |
| `dev_pro_override` | `'true'` | 개발 빌드 전용 Pro 토글 |

KV는 동기화 대상이 아니다(기기별 설정).

---

## 5. 마이그레이션 정책 (업데이트 시 데이터 유실 0)

1. 스키마는 `src/db/schema.ts` 하나뿐이다 → `npx drizzle-kit generate`로 `src/db/migrations/*.sql` + `migrations.js`를 만든다.
2. 앱 시작 시 `useMigrations(db, migrations)`. 끝나기 전에는 스플래시를 유지한다. 실패하면 오류 화면 + CSV 내보내기 탈출구(가능한 경우)를 보여준다.
3. **추가만 허용(additive-only):** 새 테이블·새 nullable(또는 기본값 있는) 컬럼·인덱스만 추가한다. 컬럼 삭제·이름 변경·타입 변경은 금지한다. 필요하면 새 컬럼을 만들어 백필하고, 옛 컬럼은 읽지 않도록만 처리한다.
4. 출시된 마이그레이션 파일은 수정하지 않는다(해시가 바뀌면 적용이 실패한다). `.gitattributes`의 LF 강제로 Windows CRLF 문제를 막는다.
5. 테스트: 이전 버전 스키마 DB 파일에 새 마이그레이션을 적용해도 행 수가 그대로인지 검증한다(Phase 2부터 픽스처 유지).

`drizzle.config.ts`:
```ts
import type { Config } from 'drizzle-kit';
export default { schema: './src/db/schema.ts', out: './src/db/migrations', dialect: 'sqlite', driver: 'expo' } satisfies Config;
```

---

## 6. CSV 입출력 포맷

- 인코딩: **UTF-8 + BOM(`\uFEFF`)**, 줄바꿈 CRLF(Excel 호환), 구분자 `,`, RFC 4180 따옴표 이스케이프.
- 범위(MVP): `srr_records`(선택한 펫, 삭제되지 않은 행). 파일명 `pawcalm_<petName>_<YYYYMMDD>.csv`.
- 헤더는 **현재 언어의 i18n 라벨**을 쓴다. 가져오기는 ko/en 라벨과 내부 키(아래 `key`)를 모두 인식한다.

| key | ko 헤더 | en 헤더 | 형식 |
|---|---|---|---|
| `id` | ID | ID | UUID(가져오기 시 선택) |
| `measured_at_local` | 측정 일시 | Measured at | `YYYY-MM-DD HH:mm`(기기 시간대) |
| `measured_at_utc` | 측정 일시(UTC) | Measured at (UTC) | ISO UTC |
| `bpm` | 호흡수(BPM) | Breaths/min | 정수 |
| `duration_sec` | 측정 시간(초) | Duration (s) | 15/30/60/빈칸 |
| `tap_count` | 탭 수 | Taps | 정수/빈칸 |
| `context_tags` | 태그 | Tags | 현재 언어 라벨을 `; `로 연결 |
| `memo` | 메모 | Memo | 텍스트 |
| `measured_by` | 측정자 | Measured by | 텍스트 |
| `pet_name` | 반려동물 | Pet | 참고용 |

**가져오기 규칙**
1. BOM 제거 → 헤더 매핑(ko/en/key) → 필수 컬럼(`bpm` + 시각 하나 이상) 검증.
2. 대상 펫은 가져오기 화면에서 사용자가 선택한다(`pet_name`은 참고용).
3. 시각: `measured_at_utc`가 있으면 우선 사용, 없으면 `measured_at_local`을 기기 시간대로 해석.
4. **중복 제거:** `id`가 로컬에 이미 있으면 skip / `id`가 없으면 `(pet_id, measured_at 분 단위, bpm)`이 같은 기존 행이 있으면 skip / 나머지는 새 UUIDv4로 insert(`source='csv'`).
5. 결과 요약: "추가 N건 · 중복 건너뜀 M건 · 오류 K건(행 번호)".
6. 같은 파일을 두 번 가져와도 결과가 같다(멱등, AC-HI3).

---

## 7. Supabase 스키마 & RLS (Phase 4 초안)

```sql
-- 공통: server_seq 시퀀스 (pull cursor)
create sequence if not exists public.sync_seq;
create or replace function public.bump_server_seq() returns trigger language plpgsql as $$
begin new.server_seq := nextval('public.sync_seq'); return new; end $$;

create table public.care_groups (
  id uuid primary key,
  invite_code char(6) not null unique,          -- [A-HJ-NP-Z2-9]{6}
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_seq bigint not null default 0
);

create table public.care_members (
  id uuid primary key,
  group_id uuid not null references public.care_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','member')),
  nickname text not null,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_seq bigint not null default 0,
  unique (group_id, user_id)
);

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
  server_seq bigint not null default 0
);

create table public.srr_records (
  id uuid primary key,
  pet_id uuid not null references public.pets(id) on delete cascade,
  bpm int not null, duration_sec int check (duration_sec in (15,30,60)), tap_count int,
  source text not null default 'tap', context_tags jsonb not null default '[]',
  memo text, measured_by_name text, measured_at timestamptz not null,
  created_at timestamptz not null, updated_at timestamptz not null, deleted_at timestamptz,
  server_seq bigint not null default 0
);
-- medications, medication_events, med_logs 도 같은 패턴 (pet_id FK + 공통 컬럼 + server_seq)

create trigger trg_seq_pets before insert or update on public.pets
  for each row execute function public.bump_server_seq();
-- ... 모든 동기화 테이블에 동일 트리거
create index on public.srr_records (pet_id, measured_at);
create index on public.srr_records (server_seq);
```

**RLS 헬퍼 & 정책**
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
create policy pets_insert on public.pets for insert with check (owner_user_id = auth.uid());
create policy pets_update on public.pets for update
  using (owner_user_id = auth.uid() or (group_id is not null and is_group_member(group_id)));
-- 물리 DELETE 정책 없음 (soft delete만). 계정 삭제는 service role Edge Function이 처리.

alter table public.srr_records enable row level security;
create policy srr_rw on public.srr_records for all
  using (can_access_pet(pet_id)) with check (can_access_pet(pet_id));
-- medications / medication_events / med_logs 동일

alter table public.care_groups enable row level security;
create policy groups_select on public.care_groups for select using (is_group_member(id));
alter table public.care_members enable row level security;
create policy members_select on public.care_members for select using (is_group_member(group_id));
```

**RPC**
- `join_group(code text, nickname text) returns uuid` — security definer. 코드를 검증하고 `care_members`에 insert한다(비멤버는 RLS 때문에 `care_groups`를 조회할 수 없어서 RPC로 처리).
- `sync_upsert_<table>(rows jsonb)` — security invoker(RLS 적용). LWW upsert:
```sql
insert into public.srr_records as t (id, pet_id, bpm, ..., updated_at, deleted_at)
select * from jsonb_populate_recordset(null::public.srr_records, rows)
on conflict (id) do update set
  bpm = excluded.bpm, memo = excluded.memo, context_tags = excluded.context_tags,
  updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
where excluded.updated_at > t.updated_at;      -- LWW: 더 최신일 때만 덮어쓰기
```
- Edge Function `delete-account` — [STORE_COMPLIANCE §7](./STORE_COMPLIANCE.md#7-계정-삭제-명세).

---

## 8. 동기화 메타데이터

| 항목 | 위치 | 용도 |
|---|---|---|
| `updated_at`(클라이언트 시각) | 로컬 + 서버 | **LWW 충돌 판정**(동률이면 id 사전순) |
| `is_synced` | 로컬 | push 대상 선별 |
| `server_seq`(서버 단조 시퀀스) | 서버 | **pull cursor**. 클라이언트 시계 오차와 무관하게 누락 없이 변경분을 가져옴 |
| `sync_cursor:<table>` | 로컬 KV | 테이블별 마지막 `server_seq` |

- 커서를 클라이언트 시각이 아닌 서버 시퀀스로 두는 이유: 가족 기기 간 시계가 몇 분 어긋나도 변경분을 놓치지 않는다.
- 로컬 → 클라우드 첫 마이그레이션: 모든 로컬 행이 `is_synced=false` 상태로 push된다 → 서버 행 수와 로컬 행 수(삭제 포함)를 비교해 검증한다.
