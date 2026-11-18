-- 0010 — 이미 올린 내 글에 사진 더 붙이기. (2026-11-18, 0009 다음에 적용)
--
-- 오너 요청: "커뮤니티에 사진을 추가할 수 있게" — 피드에서 바로, 이미 올린 내 글에도.
-- 원칙은 0009 와 같다: service_role 만 실행, 신원은 서버가 쿠키에서 읽은 값만, 사진은 "내가 올렸고 아직 안 붙은" 것만.
--
-- 오류(raise, errcode P0001): not_found(내 글이 아니거나 없음 — 둘을 구분해 알려 주지 않는다) · bad_photos
create or replace function attach_route_photos(p_actor text, p_route uuid, p_photos jsonb)
returns int
language plpgsql
set search_path = public
as $$
declare
  v_photos  text[];
  v_have    int;
  v_found   int;
  v_base    int;
begin
  -- 글을 잠근다 — 두 요청이 동시에 붙여 6장을 넘기지 않게, 붙이는 사이 글이 지워지지 않게
  perform 1 from shared_routes
   where id = p_route and author_guest_id = p_actor and not hidden
   for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  if coalesce(jsonb_typeof(p_photos), '') <> 'array' then
    raise exception 'bad_photos' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(value order by ord), '{}') into v_photos
    from jsonb_array_elements_text(p_photos) with ordinality as t(value, ord);
  if coalesce(array_length(v_photos, 1), 0) = 0
     or array_length(v_photos, 1) <> (select count(distinct p) from unnest(v_photos) p) then
    raise exception 'bad_photos' using errcode = 'P0001';
  end if;

  select count(*), coalesce(max(sort), 0) into v_have, v_base from community_photos where route_id = p_route;
  if v_have + array_length(v_photos, 1) > 6 then
    raise exception 'bad_photos' using errcode = 'P0001';
  end if;

  select count(*) into v_found from (
    select 1 from community_photos
     where path = any(v_photos) and author_guest_id = p_actor and route_id is null
     for update
  ) z;
  if v_found <> array_length(v_photos, 1) then
    raise exception 'bad_photos' using errcode = 'P0001';
  end if;

  update community_photos c
     set route_id = p_route,
         sort = v_base + t.ord
    from unnest(v_photos) with ordinality as t(path, ord)
   where c.path = t.path;

  return v_have + array_length(v_photos, 1);
end;
$$;

revoke all on function attach_route_photos(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function attach_route_photos(text, uuid, jsonb) to service_role;
