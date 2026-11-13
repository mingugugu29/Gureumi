-- 0005_save_trip.sql
-- [여행루트] 여행 저장·불러오기 — 편집기의 "💾 저장" 이 부르는 함수 셋.
--
-- 왜 SQL 함수인가: 여행 하나를 저장하면 trips·days·stops·stop_votes·places 가 같이 바뀐다.
--   supabase-js 로 테이블마다 따로 쓰면 중간에 실패했을 때 반쪽짜리 여행이 남는다.
--   함수 하나 = 트랜잭션 하나라서, 실패하면 통째로 없던 일이 된다.
--
-- 보안 (0002 와 같은 원칙):
--   · 앱은 서버 라우트에서 service_role 로만 부른다. anon/authenticated 는 실행 권한이 없다.
--   · security invoker(기본값) — 부르는 쪽(service_role) 권한으로 돈다. definer 로 올릴 이유가 없다.
--   · "누가 저장하나"(p_actor_guest) 는 **서버가 httpOnly 쿠키에서 읽은 값**만 넣는다.
--
-- 동시 저장: 갱신은 trips 행을 `for update` 로 잠근 **뒤에** updated_at 을 비교한다.
--   잠그지 않고 비교하면, 두 요청이 같은 updated_at 을 동시에 보고 둘 다 통과한다.
--
-- id 보존: days/stops 는 지우고 다시 넣지 않고 **upsert** 한다. 들어온 id 가 uuid 면 그대로 쓰고,
--   아니면(편집기에서 막 담은 장소 'day_1_search_…') 새 uuid 를 만들어 {옛 id: 새 id} 를 돌려준다.
--   편집기는 그 매핑으로 사진·메모 같은 브라우저 쪽 참조를 옮긴다.
--
-- 장소 표시 정보(이름 등)는 places_cache 에 **처음 한 번만** 넣는다(on conflict do nothing).
--   브라우저가 보낸 값으로 30일 만료를 연장하면 오래된 Google 콘텐츠를 새것처럼 들고 있게 된다.
--   만료 후 갱신은 서버 키로 실제 재조회할 때만 한다(V4 — lib/placesCache.ts setCachedDetails).

create or replace function save_trip_snapshot(
  p_trip_id             uuid,
  p_actor_guest         text,
  p_expected_updated_at timestamptz,
  p_force               boolean,
  p_trip                jsonb
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_trip_id    uuid := p_trip_id;
  v_is_new     boolean := p_trip_id is null;
  v_is_owner   boolean := p_trip_id is null;   -- 새 여행은 저장한 사람이 주최자다
  v_row        trips%rowtype;
  v_now        timestamptz := clock_timestamp();
  v_my_vote    text := 'g:' || p_actor_guest;
  v_day        jsonb;
  v_stop       jsonb;
  v_day_id     uuid;
  v_stop_id    uuid;
  v_day_map    jsonb := '{}'::jsonb;
  v_stop_map   jsonb := '{}'::jsonb;
  v_keep_days  uuid[] := '{}';
  v_keep_stops uuid[] := '{}';
  v_voter      text;
  v_added      jsonb;
begin
  if p_actor_guest is null or p_actor_guest = '' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  -- ── 권한 (modules/party/permissions.ts 와 같은 표) ─────────────────────
  --   owner : 전부
  --   editor: 장소 담기 · 순서 바꾸기 · 메모 · **자기** 투표. 제목·숙소·Day 구성·장소 삭제는 못 한다.
  --   viewer: 저장 못 한다(화면은 "내 여행으로 복사" = 새 여행 저장으로 보낸다).
  -- 화면에서 버튼을 숨기는 것과 별개로 여기서 다시 막는다 — 요청은 화면 밖에서도 만들 수 있다.

  if v_is_new then
    insert into trips (title, owner_guest_id, base_lat, base_lng, start_date, end_date,
                       mood_ids, default_radius_m, created_at, updated_at)
    values (p_trip->>'title', p_actor_guest,
            (p_trip->'base'->>'lat')::double precision, (p_trip->'base'->>'lng')::double precision,
            (p_trip->>'startDate')::date, (p_trip->>'endDate')::date,
            coalesce(array(select jsonb_array_elements_text(p_trip->'moodIds')), '{}'),
            coalesce((p_trip->>'defaultRadiusM')::int, 1500), v_now, v_now)
    returning id into v_trip_id;

    insert into trip_members (trip_id, display_name, guest_id, role)
    values (v_trip_id, '주최자', p_actor_guest, 'owner');
  else
    -- 갱신: 먼저 잠그고, 그다음 권한과 버전을 본다(잠그기 전에 비교하면 동시 저장이 둘 다 통과한다).
    select * into v_row from trips where id = v_trip_id for update;
    if not found then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    v_is_owner := v_row.owner_guest_id = p_actor_guest or exists (
      select 1 from trip_members m
       where m.trip_id = v_trip_id and m.guest_id = p_actor_guest and m.role = 'owner');
    if not v_is_owner and not exists (
      select 1 from trip_members m
       where m.trip_id = v_trip_id and m.guest_id = p_actor_guest and m.role = 'editor'
    ) then
      raise exception 'forbidden' using errcode = 'P0001';
    end if;
    if not p_force and v_row.updated_at is distinct from p_expected_updated_at then
      raise exception 'conflict' using errcode = 'P0001';
    end if;

    if v_is_owner then
      update trips set
        title = p_trip->>'title',
        base_lat = (p_trip->'base'->>'lat')::double precision,
        base_lng = (p_trip->'base'->>'lng')::double precision,
        mood_ids = coalesce(array(select jsonb_array_elements_text(p_trip->'moodIds')), '{}'),
        updated_at = v_now
      where id = v_trip_id;
    else
      update trips set updated_at = v_now where id = v_trip_id;
    end if;
    -- 날짜는 여기서 바꾸지 않는다 — Day 구성이 같이 바뀌어야 해서 별도 흐름이 필요하다.
  end if;

  for v_day in select * from jsonb_array_elements(p_trip->'days') loop
    -- 같은 여행에 같은 dayIndex 가 이미 있으면 그 행을 쓴다(days_index_unique).
    v_day_id := null;
    select id into v_day_id from days where trip_id = v_trip_id and day_index = (v_day->>'dayIndex')::int;
    if v_day_id is null then
      if not v_is_owner then
        raise exception 'forbidden' using errcode = 'P0001';  -- 편집자는 Day 를 만들 수 없다
      end if;
      insert into days (trip_id, day_index, day_date, memo)
      values (v_trip_id, (v_day->>'dayIndex')::int, nullif(v_day->>'date', '')::date, v_day->>'memo')
      returning id into v_day_id;
    elsif v_is_owner then
      update days set day_date = nullif(v_day->>'date', '')::date, memo = v_day->>'memo' where id = v_day_id;
    end if;
    v_day_map := v_day_map || jsonb_build_object(v_day->>'id', v_day_id);
    v_keep_days := v_keep_days || v_day_id;

    for v_stop in select * from jsonb_array_elements(v_day->'stops') loop
      -- 장소: place_id 는 영구 보관 가능. 좌표·분류는 처음 본 값으로 둔다.
      insert into places (place_id, category, geom)
      values (v_stop->>'placeId', v_stop->>'category',
              st_setsrid(st_makepoint((v_stop->>'lng')::double precision, (v_stop->>'lat')::double precision), 4326)::geography)
      on conflict (place_id) do nothing;

      if v_stop ? 'display' and jsonb_typeof(v_stop->'display') = 'object' then
        insert into places_cache (place_id, payload, fetched_at, expires_at)
        values (v_stop->>'placeId', v_stop->'display', v_now, v_now + interval '30 days')
        on conflict (place_id) do nothing;
      end if;

      -- 들어온 id 가 이 여행의 기존 방문지면 그대로, 아니면 새로 만든다.
      v_stop_id := null;
      if (v_stop->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        select s.id into v_stop_id from stops s join days d on d.id = s.day_id
         where s.id = (v_stop->>'id')::uuid and d.trip_id = v_trip_id;
      end if;

      if v_stop_id is null then
        -- 담은 사람: 새 여행으로 복사할 때만 원래 기록을 믿는다(남의 여행에 남의 이름을 적을 수 없다).
        v_added := case when v_is_new then v_stop->'addedBy'
                        else jsonb_build_object('kind', 'guest', 'id', p_actor_guest) end;
        insert into stops (day_id, place_id, sort_key, status, source, mood_score, note,
                           added_by_user_id, added_by_guest_id)
        values (v_day_id, v_stop->>'placeId', (v_stop->>'sortKey')::numeric,
                coalesce(v_stop->>'status', 'candidate'), coalesce(v_stop->>'source', 'search'),
                nullif(v_stop->>'moodScore', '')::numeric, v_stop->>'note',
                case when v_added->>'kind' = 'user' then (v_added->>'id')::uuid end,
                case when v_added->>'kind' = 'guest' then v_added->>'id' end)
        returning id into v_stop_id;
      else
        update stops set
          day_id = v_day_id,
          sort_key = (v_stop->>'sortKey')::numeric,
          status = coalesce(v_stop->>'status', 'candidate'),
          note = v_stop->>'note',
          updated_at = v_now
        where id = v_stop_id;
      end if;
      v_stop_map := v_stop_map || jsonb_build_object(v_stop->>'id', v_stop_id);
      v_keep_stops := v_keep_stops || v_stop_id;

      if v_is_new then
        -- 새 여행으로 복사: 투표 기록을 그대로 옮긴다.
        for v_voter in select jsonb_array_elements_text(v_stop->'voters') loop
          insert into stop_votes (stop_id, voter_key) values (v_stop_id, v_voter)
          on conflict (stop_id, voter_key) do nothing;
        end loop;
      elsif (v_stop->'voters') ? v_my_vote then
        -- 갱신: **내 투표만** 바꾼다. 남의 투표는 요청에 뭐가 오든 손대지 않는다.
        insert into stop_votes (stop_id, voter_key) values (v_stop_id, v_my_vote)
        on conflict (stop_id, voter_key) do nothing;
      else
        delete from stop_votes where stop_id = v_stop_id and voter_key = v_my_vote;
      end if;
    end loop;
  end loop;

  -- 편집기에서 지운 방문지·Day 정리 — **주최자만**. 편집자 요청에 빠진 방문지는 그대로 남는다.
  if v_is_owner then
    delete from stops s using days d
     where s.day_id = d.id and d.trip_id = v_trip_id and s.id <> all (v_keep_stops);
    delete from days where trip_id = v_trip_id and id <> all (v_keep_days);
  end if;

  return jsonb_build_object(
    'id', v_trip_id,
    'updatedAt', (select updated_at from trips where id = v_trip_id),
    'dayIds', v_day_map,
    'stopIds', v_stop_map
  );
end;
$$;

-- 여행 하나를 편집기 모양 그대로 꺼낸다. 권한 판단은 부르는 쪽(TS)이 owner/members 를 보고 한다.
create or replace function load_trip(p_trip_id uuid) returns jsonb
language sql stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', t.id, 'title', t.title, 'ownerGuestId', t.owner_guest_id,
    'base', jsonb_build_object('lat', t.base_lat, 'lng', t.base_lng),
    'startDate', t.start_date, 'endDate', t.end_date, 'moodIds', to_jsonb(t.mood_ids),
    'defaultRadiusM', t.default_radius_m, 'createdAt', t.created_at, 'updatedAt', t.updated_at,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('guestId', m.guest_id, 'userId', m.user_id, 'role', m.role,
                                          'displayName', m.display_name, 'joinedAt', m.joined_at)
                       order by m.joined_at)
        from trip_members m where m.trip_id = t.id), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'dayIndex', d.day_index, 'date', d.day_date, 'memo', d.memo,
        'stops', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', s.id, 'placeId', s.place_id, 'category', p.category,
            'lat', st_y(p.geom::geometry), 'lng', st_x(p.geom::geometry),
            'sortKey', s.sort_key, 'status', s.status, 'source', s.source,
            'moodScore', s.mood_score, 'note', s.note,
            'addedBy', case
              when s.added_by_user_id is not null then jsonb_build_object('kind', 'user', 'id', s.added_by_user_id)
              when s.added_by_guest_id is not null then jsonb_build_object('kind', 'guest', 'id', s.added_by_guest_id)
            end,
            'voters', coalesce((select jsonb_agg(v.voter_key order by v.id) from stop_votes v where v.stop_id = s.id), '[]'::jsonb),
            -- 만료된 캐시는 보내지 않는다(표시하면 안 되는 내용이다).
            'display', (select c.payload from places_cache c where c.place_id = s.place_id and c.expires_at > now())
          ) order by s.sort_key, s.id)
            from stops s join places p on p.place_id = s.place_id
           where s.day_id = d.id), '[]'::jsonb)
      ) order by d.day_index)
        from days d where d.trip_id = t.id), '[]'::jsonb)
  )
  from trips t where t.id = p_trip_id;
$$;

-- 내가 주최했거나 참여한 여행 목록(최근 수정 순).
create or replace function list_my_trips(p_actor_guest text) returns jsonb
language sql stable
set search_path = public
as $$
  select coalesce(jsonb_agg(x.item order by x.item->>'updatedAt' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', t.id, 'title', t.title, 'startDate', t.start_date, 'endDate', t.end_date,
      'updatedAt', t.updated_at,
      'role', case when t.owner_guest_id = p_actor_guest then 'owner' else m.role end,
      'dayCount', (select count(*) from days d where d.trip_id = t.id),
      'stopCount', (select count(*) from stops s join days d on d.id = s.day_id where d.trip_id = t.id)
    ) as item
    from trips t
    left join trip_members m on m.trip_id = t.id and m.guest_id = p_actor_guest
    where t.owner_guest_id = p_actor_guest or m.guest_id is not null
  ) x;
$$;

revoke all on function save_trip_snapshot(uuid, text, timestamptz, boolean, jsonb) from public, anon, authenticated;
revoke all on function load_trip(uuid) from public, anon, authenticated;
revoke all on function list_my_trips(text) from public, anon, authenticated;
grant execute on function save_trip_snapshot(uuid, text, timestamptz, boolean, jsonb) to service_role;
grant execute on function load_trip(uuid) to service_role;
grant execute on function list_my_trips(text) to service_role;
