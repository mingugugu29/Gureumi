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
--   · 0006 에 기대지 않는다(아직 적용 안 된 곳이 있다). 0001 의 places_cache 는 읽기만 한다.
--
-- 📈 2026-11-17 오너: "저장 말고 커뮤니티에 바로 올리기" — 여행을 저장하지 않아도 올린다.
--   글은 여행과 떨어진 **스냅샷**이다(올린 뒤 여행을 고쳐도 글은 그대로). 그래서 여행 주인 판정이 없다 —
--   글은 쓴 사람(기기 쿠키)의 것이다. 로그인은 다음 단계: author_user_id 칸을 미리 둔다.
--
-- 🔒 Codex 계획 검증(2026-11-17) 반영
--   ① 장소: 🔒 공용 places·places_cache 에 **아무것도 쓰지 않는다**(Codex 재검증 — 익명 글이 보낸 좌표·이름이
--      처음 본 값으로 굳으면 같은 place_id 를 쓰는 저장 여행까지 오염된다). 글 안에만 둔다:
--      route = [[{placeId, category}]] (place_id 영구 허용, 분류는 우리 값).
--      🔒 Codex 결과 검증: 익명 글이 보낸 이름을 **공용 places_cache 에 쓰지 않는다** — 쓰면 거짓 이름이
--      30일 동안 다른 여행·다른 글에도 퍼진다. 대신 이 글 안에만(route_names) 두고 **30일 뒤 지운다**
--      (Google 표시 정보 30일 규칙). 목록은 글의 이름 → 없으면 만료 안 된 places_cache 순으로 붙인다.
--      가짜 장소(예시 mock_ / 추천 샘플 sample_)는 받지 않는다 — 공개 글에 없는 가게가 실리면 안 된다.
--   ② 사진은 올릴 때마다 community_photos 에 "누가 올렸고 아직 어느 글에도 안 붙었다"를 남긴다.
--      글에는 **내가 올렸고 아직 안 붙은** 사진만 붙일 수 있다(남의 사진·다른 글 사진 재사용 불가).
--      안 붙은 채 오래된 사진은 서버가 지운다(업로드 라우트가 그 사람 것부터 정리).
--   ③ 사진 파일 이름은 무작위 uuid — 공개 URL 에 작성자 id 를 싣지 않는다(같은 사람 글끼리 묶이지 않게).

-- ──────────────────────────────────────────────────────────────
-- 1) shared_routes — 커뮤니티에 올린 루트
-- ──────────────────────────────────────────────────────────────
create table if not exists shared_routes (
  id               uuid primary key default gen_random_uuid(),
  -- 쓴 사람. 지금은 기기 쿠키의 공개 id(p_…). 로그인이 붙으면 author_user_id 를 채운다(이 기기 글을 계정으로 옮기기).
  author_guest_id  text,
  author_user_id   uuid references auth.users(id) on delete cascade,
  -- 표시용 닉네임(권한 근거 아님). 올린 순간의 이름을 남긴다 — 일행 목록과 달리 글은 혼자 쓴 것이다.
  author_name      text not null,
  title            text not null,
  region           text not null,
  themes           text[] not null default '{}',
  body             text not null default '',
  -- Day 별 장소 순서: [[{"placeId":"ChIJ…","category":"cafe"}, …], …]
  route            jsonb not null,
  -- 올린 사람이 보던 장소 이름 [["이름",…],…] — 표시용, 30일 뒤 null(create_shared_route 가 지운다)
  route_names      jsonb,
  day_count        int not null,
  stop_count       int not null,
  hidden           boolean not null default false,
  created_at       timestamptz not null default now(),

  constraint shared_routes_author_present check (author_guest_id is not null or author_user_id is not null),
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
-- 4) create_shared_route — 화면의 루트를 바로 올린다 (한 트랜잭션)
-- ──────────────────────────────────────────────────────────────
-- p_post: { authorName, title, region, themes[], body, photos[] (경로, 순서대로),
--           days: [[{placeId, category, lat, lng, display|null}, …], …] }
-- 길이·모양은 서버 라우트(zod)가 먼저 보고, 여기서 한 번 더 본다.
-- 오류(raise, errcode P0001): empty · bad_route · bad_photos · too_many
create or replace function create_shared_route(p_actor text, p_post jsonb)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_day     jsonb;
  v_stop    jsonb;
  v_ids     jsonb;
  v_names   jsonb;
  v_route   jsonb := '[]'::jsonb;
  v_route_names jsonb := '[]'::jsonb;
  v_days    int := 0;
  v_stops   int := 0;
  v_now     timestamptz := now();
  v_photos  text[];
  v_found   int;
  v_id      uuid;
begin
  -- 30일 지난 글의 장소 이름을 지운다(따로 도는 정리 작업이 없어서, 글이 올라올 때마다 한 번씩)
  update shared_routes set route_names = null
   where route_names is not null and created_at < v_now - interval '30 days';

  -- 하루 10개까지(도배 방지 — 메모리 레이트리밋은 서버 인스턴스마다 따로라 DB 에서 한 번 더)
  if (select count(*) from shared_routes
       where author_guest_id = p_actor and created_at > v_now - interval '1 day') >= 10 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;

  if coalesce(jsonb_typeof(p_post->'days'), '') <> 'array' or jsonb_array_length(p_post->'days') not between 1 and 30 then
    raise exception 'bad_route' using errcode = 'P0001';
  end if;

  for v_day in select value from jsonb_array_elements(p_post->'days') loop
    if jsonb_typeof(v_day) <> 'array' or jsonb_array_length(v_day) > 50 then
      raise exception 'bad_route' using errcode = 'P0001';
    end if;
    v_ids := '[]'::jsonb;
    v_names := '[]'::jsonb;
    for v_stop in select value from jsonb_array_elements(v_day) loop
      if coalesce(v_stop->>'placeId', '') = '' or char_length(v_stop->>'placeId') > 300
         or (v_stop->>'placeId') ~ '^(mock_|sample_)'
         or coalesce(v_stop->>'category', '') not in ('restaurant', 'cafe', 'activity', 'other')
         or coalesce(jsonb_typeof(v_stop->'lat'), '') <> 'number' or coalesce(jsonb_typeof(v_stop->'lng'), '') <> 'number'
         or abs((v_stop->>'lat')::double precision) > 90 or abs((v_stop->>'lng')::double precision) > 180 then
        raise exception 'bad_route' using errcode = 'P0001';
      end if;
      -- 공용 places 에는 쓰지 않는다(위 ①) — 이 글 안에 place_id·분류만
      v_ids := v_ids || jsonb_build_array(jsonb_build_object(
                 'placeId', v_stop->>'placeId', 'category', v_stop->>'category'));
      v_names := v_names || to_jsonb(left(coalesce(v_stop->'display'->>'name', ''), 200));
      v_stops := v_stops + 1;
    end loop;
    -- 빈 Day 도 빈 배열로 남긴다(Day 번호가 밀리지 않게)
    v_route := v_route || jsonb_build_array(v_ids);
    v_route_names := v_route_names || jsonb_build_array(v_names);
    v_days := v_days + 1;
  end loop;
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

  insert into shared_routes (author_guest_id, author_name, title, region, themes, body,
                             route, route_names, day_count, stop_count)
  values (p_actor,
          btrim(p_post->>'authorName'), btrim(p_post->>'title'), btrim(p_post->>'region'),
          coalesce((select array_agg(t) from jsonb_array_elements_text(coalesce(p_post->'themes', '[]'::jsonb)) t), '{}'),
          coalesce(p_post->>'body', ''),
          v_route, v_route_names, v_days, v_stops)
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
-- 장소 이름은 글의 route_names(30일 안) → 만료 안 된 places_cache 순. 공용 places 는 보지 않는다.
-- 작성자 id 는 내보내지 않는다 — "내 글인가"만.
-- p_only_mine: 마이페이지 "내가 올린 글" — 내 글만(신원이 없으면 빈 목록).
create or replace function list_shared_routes(p_actor text, p_limit int, p_only_mine boolean default false)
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
                   'placeId', case when jsonb_typeof(pid.value) = 'string' then pid.value #>> '{}'
                                   else pid.value->>'placeId' end,
                   'category', pid.value->>'category',
                   -- 글의 이름(30일 안) → 없으면 만료 안 된 공용 캐시
                   'name', coalesce(
                     case when r.created_at > now() - interval '30 days'
                          then nullif(r.route_names->(day.ord::int - 1)->>(pid.ord::int - 1), '') end,
                     (select c.payload->>'name' from places_cache c
                       where c.place_id = (case when jsonb_typeof(pid.value) = 'string' then pid.value #>> '{}'
                                                else pid.value->>'placeId' end)
                         and c.expires_at > now()))
                 ) order by pid.ord), '[]'::jsonb)
            from jsonb_array_elements(day.value) with ordinality as pid(value, ord)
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
      and (not p_only_mine or (p_actor is not null and r.author_guest_id = p_actor))
    order by r.created_at desc
    limit greatest(1, least(p_limit, 50))
  ) x;
$$;

revoke all on function create_shared_route(text, jsonb) from public, anon, authenticated;
revoke all on function list_shared_routes(text, int, boolean) from public, anon, authenticated;
grant execute on function create_shared_route(text, jsonb) to service_role;
grant execute on function list_shared_routes(text, int, boolean) to service_role;
