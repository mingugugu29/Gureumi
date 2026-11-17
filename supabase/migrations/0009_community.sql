-- 0009 — 커뮤니티에 여행 루트 올리기 + 사진. (2026-11-17, 단계 F 의 첫 조각)
--
-- 오너 요청: "커뮤니티에 여행루트를 올릴 때 사진도 같이" — 실제 서버 저장까지.
-- 이번에 하는 것: 올리기(사진 최대 6장) · 목록 · 내 글 내리기.
-- 다음으로 미룬 것: 좋아요·저장·댓글·신고·가져오기(route_likes 등), 기록 글 골라 붙이기.
--
-- 원칙은 0005·0006 과 같다
--   · 모든 접근은 서버 라우트의 service_role 로만. RLS 는 켜고 정책은 만들지 않는다(deny-by-default).
--   · 함수는 security invoker, 실행 권한은 service_role 에게만.
--   · 신원(공개 guest id `p_…`)은 서버가 httpOnly 쿠키에서 읽은 값만 넘어온다.
--   · 0006 에 기대지 않는다(아직 적용 안 된 곳이 있다) — 주최자 판정은 0004 테이블을 직접 본다.
--
-- 🔒 Codex 계획 검증(2026-11-17) 반영
--   ① 루트 스냅샷은 **서버가 DB 의 저장된 여행에서 직접** 만든다. 브라우저가 보낸 장소 목록·이름을 믿지 않는다
--      → 남의 여행을 올리거나, Google 표시 정보를 영구 저장으로 밀어 넣는 길이 없다.
--      스냅샷에는 place_id 만 남긴다(영구 보관 허용). 이름은 읽을 때 places_cache(≤30일)에서만 붙인다.
--   ② 사진은 올릴 때마다 community_photos 에 "누가 올렸고 아직 어느 글에도 안 붙었다"를 남긴다.
--      글에는 **내가 올렸고 아직 안 붙은** 사진만 붙일 수 있다(남의 사진·다른 글 사진 재사용 불가).
--      안 붙은 채 오래된 사진은 서버가 지운다(업로드 라우트가 그 사람 것부터 정리).
--   ③ 사진 파일 이름은 무작위 uuid — 공개 URL 에 작성자 id 를 싣지 않는다(같은 사람 글끼리 묶이지 않게).

-- ──────────────────────────────────────────────────────────────
-- 1) shared_routes — 커뮤니티에 올린 루트
-- ──────────────────────────────────────────────────────────────
create table if not exists shared_routes (
  id               uuid primary key default gen_random_uuid(),
  -- 원래 여행. 여행을 지워도 올린 글은 남는다(올린 순간의 스냅샷이다).
  trip_id          uuid references trips(id) on delete set null,
  author_guest_id  text not null,
  -- 표시용 닉네임(권한 근거 아님). 올린 순간의 이름을 남긴다 — 일행 목록과 달리 글은 혼자 쓴 것이다.
  author_name      text not null,
  title            text not null,
  region           text not null,
  themes           text[] not null default '{}',
  body             text not null default '',
  -- Day 별 place_id 순서: [["ChIJ…","ChIJ…"], ["ChIJ…"]]
  route            jsonb not null,
  day_count        int not null,
  stop_count       int not null,
  hidden           boolean not null default false,
  created_at       timestamptz not null default now(),

  constraint shared_routes_author_name_len check (char_length(btrim(author_name)) between 1 and 12),
  constraint shared_routes_title_len  check (char_length(btrim(title)) between 1 and 60),
  constraint shared_routes_region_len check (char_length(btrim(region)) between 1 and 30),
  constraint shared_routes_body_len   check (char_length(body) <= 1000),
  constraint shared_routes_themes_max check (coalesce(array_length(themes, 1), 0) <= 5),
  constraint shared_routes_route_array check (jsonb_typeof(route) = 'array'),
  constraint shared_routes_counts check (day_count between 1 and 30 and stop_count between 1 and 1500)
);
create index if not exists shared_routes_created_idx on shared_routes (created_at desc) where not hidden;
create index if not exists shared_routes_author_idx on shared_routes (author_guest_id, created_at desc);

alter table shared_routes enable row level security;

-- ──────────────────────────────────────────────────────────────
-- 2) community_photos — 올린 사진 한 장 = 한 줄
-- ──────────────────────────────────────────────────────────────
-- route_id 가 null 이면 "올렸지만 아직 글에 안 붙음". 글을 지우면 줄도 같이 지워진다(cascade) —
--   파일(Storage)은 서버 라우트가 **줄을 지우기 전에** 경로를 읽어 지운다.
create table if not exists community_photos (
  path             text primary key,             -- 버킷 안 경로: '<uuid>.jpg'
  author_guest_id  text not null,
  route_id         uuid references shared_routes(id) on delete cascade,
  sort             int not null default 0,
  created_at       timestamptz not null default now(),
  constraint community_photos_path_shape check (path ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$')
);
create index if not exists community_photos_route_idx on community_photos (route_id, sort);
create index if not exists community_photos_unattached_idx
  on community_photos (author_guest_id, created_at) where route_id is null;

alter table community_photos enable row level security;

-- ──────────────────────────────────────────────────────────────
-- 3) 사진 버킷 — 공개 읽기(글이 공개라 사진도 공개), 쓰기는 service_role 만
-- ──────────────────────────────────────────────────────────────
-- ⚠️ public 버킷: URL 을 아는 누구나 볼 수 있다. 글을 지우면 파일도 지우지만 CDN 에 잠깐 남을 수 있다.
--   올리는 화면에 "누구나 볼 수 있어요"라고 적는다. 위치 정보(EXIF)는 브라우저에서 다시 그려 지운 뒤 올린다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-photos', 'community-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ──────────────────────────────────────────────────────────────
-- 4) create_shared_route — 저장된 여행에서 루트를 떠서 올린다 (한 트랜잭션)
-- ──────────────────────────────────────────────────────────────
-- p_post: { authorName, title, region, themes[], body, photos[] (경로, 순서대로) }
-- 오류(raise, errcode P0001): not_found · forbidden · empty · bad_photos · too_many
create or replace function create_shared_route(p_actor text, p_trip_id uuid, p_post jsonb)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_owner   text;
  v_route   jsonb;
  v_days    int;
  v_stops   int;
  v_photos  text[];
  v_found   int;
  v_id      uuid;
begin
  select owner_guest_id into v_owner from trips where id = p_trip_id for share;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  -- 주최자만 — 0005 save_trip_snapshot 의 v_is_owner 와 같은 판정(0006 trip_role 에 기대지 않는다)
  if not (v_owner = p_actor or exists (
    select 1 from trip_members m where m.trip_id = p_trip_id and m.guest_id = p_actor and m.role = 'owner'
  )) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  -- 하루 10개까지(도배 방지 — 메모리 레이트리밋은 서버 인스턴스마다 따로라 DB 에서 한 번 더)
  if (select count(*) from shared_routes
       where author_guest_id = p_actor and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;

  -- 루트: Day 순서대로, Day 안은 sort_key 순서. 빈 Day 는 빈 배열로 남긴다(Day 번호가 밀리지 않게).
  select coalesce(jsonb_agg(day_places order by day_index), '[]'::jsonb), count(*)
    into v_route, v_days
    from (
      select d.day_index,
             coalesce((select jsonb_agg(s.place_id order by s.sort_key, s.id) from stops s where s.day_id = d.id),
                      '[]'::jsonb) as day_places
        from days d where d.trip_id = p_trip_id
    ) x;
  select count(*) into v_stops from stops s join days d on d.id = s.day_id where d.trip_id = p_trip_id;
  if v_stops = 0 then
    raise exception 'empty' using errcode = 'P0001';
  end if;

  -- 사진: 최대 6장, 겹치면 안 되고, 전부 **내가 올렸고 아직 안 붙은** 것이어야 한다. 잠가서 두 글이 같이 못 가져가게.
  select coalesce(array_agg(value order by ord), '{}') into v_photos
    from jsonb_array_elements_text(coalesce(p_post->'photos', '[]'::jsonb)) with ordinality as t(value, ord);
  if coalesce(array_length(v_photos, 1), 0) > 6
     or coalesce(array_length(v_photos, 1), 0) <> (select count(distinct p) from unnest(v_photos) p) then
    raise exception 'bad_photos' using errcode = 'P0001';
  end if;
  if coalesce(array_length(v_photos, 1), 0) > 0 then
    select count(*) into v_found from (
      select 1 from community_photos
       where path = any(v_photos) and author_guest_id = p_actor and route_id is null
       for update
    ) z;
    if v_found <> array_length(v_photos, 1) then
      raise exception 'bad_photos' using errcode = 'P0001';
    end if;
  end if;

  insert into shared_routes (trip_id, author_guest_id, author_name, title, region, themes, body,
                             route, day_count, stop_count)
  values (p_trip_id, p_actor,
          btrim(p_post->>'authorName'), btrim(p_post->>'title'), btrim(p_post->>'region'),
          coalesce((select array_agg(t) from jsonb_array_elements_text(coalesce(p_post->'themes', '[]'::jsonb)) t), '{}'),
          coalesce(p_post->>'body', ''),
          v_route, v_days, v_stops)
  returning id into v_id;

  update community_photos c
     set route_id = v_id,
         sort = t.ord
    from unnest(v_photos) with ordinality as t(path, ord)
   where c.path = t.path;

  return v_id;
end;
$$;

-- ──────────────────────────────────────────────────────────────
-- 5) list_shared_routes — 최신순 목록 (숨긴 글 제외)
-- ──────────────────────────────────────────────────────────────
-- 장소 이름·좌표는 places / places_cache 에서 붙인다. 만료된 캐시는 보내지 않는다(0005 load 와 같다).
-- 작성자 id 는 내보내지 않는다 — "내 글인가"만.
create or replace function list_shared_routes(p_actor text, p_limit int)
returns jsonb
language sql stable
set search_path = public
as $$
  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb)
  from (
    select r.created_at, jsonb_build_object(
      'id', r.id,
      'title', r.title,
      'region', r.region,
      'themes', to_jsonb(r.themes),
      'body', r.body,
      'authorName', r.author_name,
      'mine', (p_actor is not null and r.author_guest_id = p_actor),
      'createdAt', r.created_at,
      'dayCount', r.day_count,
      'stopCount', r.stop_count,
      'days', (
        select coalesce(jsonb_agg((
          select coalesce(jsonb_agg(jsonb_build_object(
                   'placeId', pid.value,
                   'category', p.category,
                   'name', (select c.payload->>'name' from places_cache c
                             where c.place_id = pid.value and c.expires_at > now())
                 ) order by pid.ord), '[]'::jsonb)
            from jsonb_array_elements_text(day.value) with ordinality as pid(value, ord)
            left join places p on p.place_id = pid.value
        ) order by day.ord), '[]'::jsonb)
        from jsonb_array_elements(r.route) with ordinality as day(value, ord)
      ),
      'photos', (
        select coalesce(jsonb_agg(ph.path order by ph.sort), '[]'::jsonb)
          from community_photos ph where ph.route_id = r.id
      )
    ) as item
    from shared_routes r
    where not r.hidden
    order by r.created_at desc
    limit greatest(1, least(p_limit, 50))
  ) x;
$$;

revoke all on function create_shared_route(text, uuid, jsonb) from public, anon, authenticated;
revoke all on function list_shared_routes(text, int) from public, anon, authenticated;
grant execute on function create_shared_route(text, uuid, jsonb) to service_role;
grant execute on function list_shared_routes(text, int) to service_role;
