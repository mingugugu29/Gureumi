-- 0004_trip_day_stop.sql
-- v2 스키마: 여행 루트 플래너 + 일행 협업 (기획서 07_제품기획_v2_여행루트_일행.md §6)
--
-- 구조:  Trip(여행) → Day(일자) → Stop(방문지) → Vote(투표)
--        TripMember(일행)  ·  TripInvite(초대링크)
--
-- ⚠️ 이 마이그레이션은 **추가(additive)만** 한다. 기존 v1 테이블(courses/course_slots)은
--    건드리지 않고 그대로 둔다. v1 → v2 데이터 이전·정리는 V2 단계(타입 전환)에서 별도 처리.
--
-- 정책 유지(0001과 동일): 장소의 영구 식별자는 place_id뿐. 이름/평점/사진 등 Google 콘텐츠는
--    places_cache(TTL ≤ 30일)·nearby_cache에만 보관하고 이 테이블들엔 저장하지 않는다.

-- ──────────────────────────────────────────────────────────────
-- 1) trips — 여행 한 건
-- ──────────────────────────────────────────────────────────────
-- 소유자 식별: §12 "완전 익명 MVP" 정책을 유지하면서 나중에 로그인을 붙일 수 있게
--   user_id / guest_id 둘 다 nullable 로 두고 "최소 하나는 있어야 한다"만 강제한다.
--   (지금은 guest_id 만 채워짐. 로그인 도입 시 user_id 경로가 그대로 열린다.)
create table trips (
  id               uuid primary key default gen_random_uuid(),
  title            text not null,
  -- on delete cascade 인 이유: set null 로 두면 "소유자 최소 하나" 체크와 충돌해
  --   계정 삭제 자체가 DB에서 거부된다. 계정을 지우면 그 사람의 여행도 함께 정리한다.
  owner_user_id    uuid references auth.users(id) on delete cascade,
  owner_guest_id   text,                          -- 서버 발급 랜덤 게스트 ID
  base_lat         double precision not null,     -- 기준 위치(숙소/만나는 곳) — Trip당 1개
  base_lng         double precision not null,
  start_date       date not null,
  end_date         date not null,
  mood_ids         text[] not null default '{}',  -- 선택 무드(0개 허용: 직접 검색만 쓰는 경우)
  default_radius_m int  not null default 1500,    -- 추천 기본 반경
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  -- 소유자는 로그인 사용자이거나 게스트이거나, 최소 하나는 있어야 한다
  constraint trips_owner_present
    check (owner_user_id is not null or owner_guest_id is not null),
  -- 종료일이 시작일보다 앞설 수 없다
  constraint trips_date_order
    check (end_date >= start_date)
);
create index trips_owner_user_id_idx  on trips (owner_user_id);
create index trips_owner_guest_id_idx on trips (owner_guest_id);

-- ──────────────────────────────────────────────────────────────
-- 2) days — 여행의 하루
-- ──────────────────────────────────────────────────────────────
-- Day 1개 = v1의 "코스 1개". Day가 1개면 데이트, N개면 여행 (별도 모드 구분 없음).
-- day_date 는 trip.start_date + day_index 로 계산 가능하지만, 일정 변경(날짜 밀기)을 대비해
--   실제 날짜를 들고 있는다. 미정일 수 있으므로 nullable.
--   (칼럼명을 date 가 아니라 day_date 로 둔 건, date 가 타입 이름과 겹쳐 쿼리가 헷갈리기 때문)
create table days (
  id        uuid primary key default gen_random_uuid(),
  trip_id   uuid not null references trips(id) on delete cascade,
  day_index int  not null,                        -- 1부터 시작 (Day1, Day2 …)
  day_date  date,
  memo      text,
  created_at timestamptz not null default now(),

  -- 같은 여행에 Day2가 둘일 수 없다
  constraint days_index_unique unique (trip_id, day_index),
  constraint days_index_positive check (day_index >= 1)
);
create index days_trip_id_idx on days (trip_id);

-- ──────────────────────────────────────────────────────────────
-- 3) stops — Day 안의 방문지 한 곳
-- ──────────────────────────────────────────────────────────────
-- ⚠️ v1의 course_slots(0=맛집/1=카페/2=놀거리 고정 3슬롯)를 대체한다.
--    v2는 Day당 개수 자유이므로 slot_order(정수 고정) 대신 sort_key(소수)를 쓴다.
--
-- sort_key 를 numeric 으로 둔 이유(= fractional index):
--    정수 인덱스는 중간 삽입 시 뒤쪽 행을 전부 다시 써야 해서, 일행 둘이 동시에 드래그하면
--    서로의 변경을 덮어쓴다. 소수를 쓰면 1과 2 사이 삽입 = 1.5 한 행만 쓰면 되므로
--    다른 사람이 건드린 행과 충돌하지 않는다. (기획서 §7-2)
--    → unique 제약을 걸지 않는다. 동시 삽입으로 값이 겹쳐도 실패시키지 않고,
--      표시 순서만 id 로 안정 정렬한다(order by sort_key, id).
--
-- place_id FK: 참조 무결성을 위해 places 를 가리킨다. 추천/검색으로 담기 직전에
--    places 로 upsert 하는 기존 패턴(upsertPlaces)을 그대로 따른다.
--    직접 검색으로 담은 장소는 우리 분류가 불분명할 수 있으므로 places.category 에 'other' 허용.
create table stops (
  id                 uuid primary key default gen_random_uuid(),
  day_id             uuid not null references days(id) on delete cascade,
  place_id           text not null references places(place_id),
  sort_key           numeric not null,
  status             text not null default 'candidate',
  source             text not null default 'recommend',  -- 어떻게 담겼는지(분석용)
  mood_score         numeric,                            -- 담긴 시점 무드 적합 점수(근사치)
  note               text,
  added_by_user_id   uuid references auth.users(id) on delete set null,
  added_by_guest_id  text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  -- 후보로 담겼는지, 최종 확정인지
  constraint stops_status_valid
    check (status in ('candidate', 'confirmed')),
  constraint stops_source_valid
    check (source in ('recommend', 'search'))
  -- 참고: "담은 사람이 반드시 있어야 한다"는 체크는 일부러 걸지 않는다.
  --   계정이 삭제되면 added_by_user_id 가 NULL 이 되는데(set null), 체크가 있으면
  --   그 삭제가 DB에서 거부된다. 작성자 표기는 사라져도 일정 자체는 남아야 한다.
);
-- "이 Day의 방문지를 순서대로" — 가장 자주 하는 질문이라 복합 인덱스로 한 번에 푼다
create index stops_day_sort_idx on stops (day_id, sort_key);
create index stops_place_id_idx on stops (place_id);

-- 참고: unique(day_id, place_id) 는 일부러 걸지 않는다.
--   같은 날 같은 곳을 두 번 들르는 일정(예: 숙소 복귀 후 재출발)이 정상적으로 가능해야 한다.
--   중복 담기 방지는 UI에서 "이미 담은 곳이에요" 안내로 처리한다.

-- ──────────────────────────────────────────────────────────────
-- 4) stop_votes — 후보 장소에 대한 일행 투표(👍)
-- ──────────────────────────────────────────────────────────────
-- voter_key 를 단일 text 로 둔 이유: user_id / guest_id 를 두 칼럼으로 나누면
--   "한 사람이 한 번만" 제약을 하나의 unique 로 걸 수 없다(NULL 비교 문제).
--   서버에서 'u:<uuid>' / 'g:<guest_id>' 형태로 정규화해 넣는다.
create table stop_votes (
  id         bigserial primary key,
  stop_id    uuid not null references stops(id) on delete cascade,
  voter_key  text not null,                     -- 'u:<user_id>' | 'g:<guest_id>'
  created_at timestamptz not null default now(),

  -- 같은 사람이 같은 장소에 두 번 투표할 수 없다
  constraint stop_votes_once unique (stop_id, voter_key)
);
create index stop_votes_stop_id_idx on stop_votes (stop_id);

-- ──────────────────────────────────────────────────────────────
-- 5) trip_members — 일행 (여행 ↔ 사람, N:M 중간 테이블)
-- ──────────────────────────────────────────────────────────────
-- 권한 3종(기획서 §7-1):
--   owner  = 전부 (삭제·날짜변경·링크관리 포함)
--   editor = 추가·투표·순서변경
--   viewer = 보기만
create table trip_members (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references trips(id) on delete cascade,
  display_name text not null,                   -- 표시용 닉네임 (권한 근거 아님)
  user_id      uuid references auth.users(id) on delete cascade,
  guest_id     text,                            -- 서버 발급 랜덤 ID
  role         text not null default 'editor',
  invite_id    uuid,                            -- 어느 링크로 들어왔는지 (FK는 아래에서 추가)
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz,

  constraint trip_members_role_valid
    check (role in ('owner', 'editor', 'viewer')),
  constraint trip_members_identity_present
    check (user_id is not null or guest_id is not null)
);
create index trip_members_trip_id_idx on trip_members (trip_id);

-- 같은 여행에 같은 사람이 두 번 등록되지 않게 — NULL 은 제외해야 하므로 partial unique index
create unique index trip_members_trip_user_unique
  on trip_members (trip_id, user_id)  where user_id  is not null;
create unique index trip_members_trip_guest_unique
  on trip_members (trip_id, guest_id) where guest_id is not null;

-- ──────────────────────────────────────────────────────────────
-- 6) trip_invites — 초대 링크
-- ──────────────────────────────────────────────────────────────
-- 🔒 원본 토큰을 저장하지 않고 **해시만** 저장한다(기획서 §7-1).
--    DB가 유출돼도 링크를 복원할 수 없다. 원본은 발급 순간 한 번만 오너에게 보여준다.
--    서버는 들어온 토큰을 같은 방식으로 해시해 비교한다. 토큰은 128bit 이상 랜덤.
--
-- 폐기(revoke)는 행을 지우지 않고 revoked_at 을 찍는다 — "누가 언제 끊었는지"가 남아야 한다.
create table trip_invites (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references trips(id) on delete cascade,
  token_hash text not null unique,              -- sha256(token) 등
  role       text not null default 'editor',    -- 이 링크로 들어온 사람에게 줄 권한
  label      text,                              -- '카톡방용' 같은 메모(선택)
  created_at timestamptz not null default now(),
  expires_at timestamptz,                       -- NULL = 무기한
  revoked_at timestamptz,                       -- NULL = 유효

  -- 초대 링크로는 owner 권한을 줄 수 없다 (오너 탈취 방지)
  constraint trip_invites_role_valid
    check (role in ('editor', 'viewer'))
);
create index trip_invites_trip_id_idx on trip_invites (trip_id);

-- members.invite_id → invites.id (invites 생성 후에 FK 추가)
alter table trip_members
  add constraint trip_members_invite_fk
  foreign key (invite_id) references trip_invites(id) on delete set null;

-- ──────────────────────────────────────────────────────────────
-- 7) RLS — 0002와 동일한 deny-by-default
-- ──────────────────────────────────────────────────────────────
-- 현 아키텍처상 모든 DB 접근은 서버 라우트의 service_role 키로만 이루어지므로
--   정책을 하나도 만들지 않으면 anon/authenticated 의 직접 접근이 전면 차단된다.
--   게스트 권한(editor/viewer) 판정은 서버가 토큰·게스트ID를 검증해 수행한다.
--
-- ⚠️ 브라우저에서 Supabase 를 직접 호출하도록 바꿀 때(예: Realtime 구독)는
--    여기에 최소 범위 정책을 명시적으로 추가해야 한다. 그 전까진 열지 않는다.
alter table trips        enable row level security;
alter table days         enable row level security;
alter table stops        enable row level security;
alter table stop_votes   enable row level security;
alter table trip_members enable row level security;
alter table trip_invites enable row level security;
