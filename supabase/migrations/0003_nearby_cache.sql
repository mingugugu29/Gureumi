-- 0003_nearby_cache.sql
-- Nearby Search 결과 캐시(비용 절감). 같은 지역·반경·카테고리의 반복 추천 시 Google 재호출 회피.
-- 정책(AC-15): Nearby 결과엔 표시용 Google 콘텐츠(이름/평점/사진)가 포함 → TTL ≤ 30일로만 보관.
--   place_id 영구저장은 places 테이블이 담당(캐시 miss 시 upsertPlaces).

create table nearby_cache (
  cache_key  text primary key,          -- 'category:lat:lng:radius' 공간 버킷 키(≈100m 격자)
  payload    jsonb not null,            -- 정규화된 Place[] (표시용 Google 콘텐츠 포함)
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null       -- fetched_at + NEARBY_CACHE_TTL_DAYS(기본 7일, 최대 30일)
);
create index nearby_cache_expires_idx on nearby_cache (expires_at);

-- 0002 와 동일하게 RLS deny-by-default: 서버 service_role 만 접근(anon/authenticated 전면 차단).
alter table nearby_cache enable row level security;
