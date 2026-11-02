-- 0001_init.sql
-- 데이트 코스 추천 서비스 초기 스키마 (계획 §4).
-- 정책: 장소의 영구 식별자는 place_id뿐. Google 콘텐츠는 places_cache(TTL ≤ 30일)에만 보관.

-- PostGIS: 좌표/반경 쿼리 (자체 거리쿼리·콜드캐시용)
create extension if not exists postgis;

-- ── 무드 정의 (5종 시드) ─────────────────────────────────────
create table moods (
  id         text primary key,   -- 'quiet','aesthetic','study','nightview','value'
  label_ko   text not null,
  emoji      text,
  sort_order int  not null
);

-- ── 옵션A 규칙표 (types/attributes → 무드 점수) ───────────────
-- 코드 상수 대신 DB로 관리해 코드 수정 없이 가중치 튜닝.
create table mood_rules (
  id           bigserial primary key,
  mood_id      text    not null references moods(id),
  signal_type  text    not null,   -- 'place_type'|'attribute'|'rating_band'|'review_count_band'|'keyword'
  signal_value text    not null,   -- e.g. 'book_store', 'cafe', 'rating>=4.3'
  weight       numeric not null,   -- 가중치(양/음)
  category     text                -- 'restaurant'|'cafe'|'activity' (NULL=공통)
);
create index mood_rules_mood_id_idx on mood_rules (mood_id);

-- ── 영구 저장 가능한 최소 식별자 (Google ToS: place_id만) ─────
create table places (
  place_id      text primary key,
  category      text not null,                 -- 'restaurant'|'cafe'|'activity' (우리 분류)
  geom          geography(Point, 4326),        -- PostGIS 좌표
  first_seen_at timestamptz not null default now()
);
create index places_geom_idx on places using gist (geom);
create index places_category_idx on places (category);

-- ── 표시용 단기 캐시 (TTL ≤ 30일, 만료 시 재호출) ────────────
create table places_cache (
  place_id   text primary key references places(place_id) on delete cascade,
  payload    jsonb not null,                   -- name/rating/photos/opening_hours 등 FieldMask 결과
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null              -- fetched_at + 최대 30일
);
create index places_cache_expires_idx on places_cache (expires_at);

-- ── 사용자/코스 (auth.users 연계) ────────────────────────────
create table courses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users(id), -- NULL 허용(비로그인 임시) — 정책 §12 결정 대기
  anchor_lat   double precision not null,      -- 숙소 좌표
  anchor_lng   double precision not null,
  radius_m     int  not null,
  mood_ids     text[] not null,                -- 선택 무드
  share_slug   text unique,                    -- 공유 URL용
  total_dist_m int,                            -- 코스 동선 총거리
  created_at   timestamptz not null default now(),
  saved_at     timestamptz                     -- 저장 시각(KPI① 신호)
);
create index courses_user_id_idx on courses (user_id);

create table course_slots (
  id         bigserial primary key,
  course_id  uuid not null references courses(id) on delete cascade,
  slot_order int  not null,                    -- 0=맛집, 1=카페, 2=놀거리 (순서 고정)
  category   text not null,
  place_id   text references places(place_id),
  mood_score numeric,                          -- 선정 시점 무드 적합 점수(근사치)
  swap_count int not null default 0            -- 이 슬롯 재추천 횟수(KPI② 신호)
);
create index course_slots_course_id_idx on course_slots (course_id);

-- ── 피드백 (옵션C 데이터 수집 시드) ──────────────────────────
create table feedback (
  id         bigserial primary key,
  place_id   text references places(place_id),
  course_id  uuid references courses(id),
  mood_id    text references moods(id),        -- 어떤 무드 맥락의 평가인지
  verdict    text not null,                    -- 'match' | 'mismatch'
  user_id    uuid,
  created_at timestamptz not null default now()
);
create index feedback_place_id_idx on feedback (place_id);

-- ── KPI 산출용 이벤트 로그(경량) ─────────────────────────────
create table events (
  id         bigserial primary key,
  name       text not null,                    -- 'course_generated'|'course_saved'|'course_shared'|'slot_swapped'|'feedback'
  course_id  uuid,
  props      jsonb,
  created_at timestamptz not null default now()
);
create index events_name_idx on events (name);
create index events_created_at_idx on events (created_at);

-- ── 시드: 무드 5종 ───────────────────────────────────────────
insert into moods (id, label_ko, emoji, sort_order) values
  ('quiet',     '조용한',       '🤫', 1),
  ('aesthetic', '감성있는',     '🌸', 2),
  ('study',     '공부하기좋은', '📚', 3),
  ('nightview', '야경좋은',     '🌃', 4),
  ('value',     '가성비',       '💰', 5);

-- ── 시드: 옵션A 초기 규칙 (계획 §6 매핑 초안) ────────────────
-- 양(+)/음(-) 신호. 실데이터로 가중치 튜닝 예정.
insert into mood_rules (mood_id, signal_type, signal_value, weight, category) values
  -- 조용한
  ('quiet',     'place_type',        'library',          1.0,  null),
  ('quiet',     'place_type',        'book_store',       0.8,  null),
  ('quiet',     'place_type',        'park',             0.6,  'activity'),
  ('quiet',     'place_type',        'bar',             -1.0,  null),
  ('quiet',     'place_type',        'night_club',      -1.0,  null),
  ('quiet',     'review_count_band', 'count>=1000',     -0.5,  null),
  -- 감성있는
  ('aesthetic', 'place_type',        'cafe',             0.5,  'cafe'),
  ('aesthetic', 'rating_band',       'rating>=4.3',      0.6,  null),
  ('aesthetic', 'place_type',        'art_gallery',      0.8,  'activity'),
  ('aesthetic', 'place_type',        'tourist_attraction',0.5, 'activity'),
  ('aesthetic', 'place_type',        'fast_food',       -0.6,  null),
  ('aesthetic', 'place_type',        'convenience_store',-0.6, null),
  -- 공부하기좋은
  ('study',     'place_type',        'library',          1.0,  null),
  ('study',     'place_type',        'book_store',       0.8,  null),
  ('study',     'place_type',        'cafe',             0.4,  'cafe'),
  ('study',     'place_type',        'bar',             -1.0,  null),
  ('study',     'place_type',        'night_club',      -1.0,  null),
  -- 야경좋은
  ('nightview', 'place_type',        'tourist_attraction',0.7, 'activity'),
  ('nightview', 'place_type',        'park',             0.4,  'activity'),
  ('nightview', 'attribute',         'open_after_20h',   0.6,  null),
  -- 가성비
  ('value',     'attribute',         'price_level_low',  0.8,  null),
  ('value',     'rating_band',       'rating>=4.3',      0.5,  null),
  ('value',     'place_type',        'meal_takeaway',    0.4,  'restaurant'),
  ('value',     'attribute',         'price_level_high',-0.8,  null);
