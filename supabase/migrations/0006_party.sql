-- 0006 — 일행 실DB 연결: 초대 링크로 참여 · 권한 판정 · 일행 코멘트. (2026-11-13)
--
-- 0004 에 trip_members · trip_invites 테이블은 이미 있다. 그동안 초대·일행은 메모리 목업
--   (modules/party/inviteStore.ts · memberStore.ts)으로만 돌았고, 저장한 여행(/trip/<uuid>)에서는
--   숨겨 두었다. 이 마이그레이션은 그 둘을 실DB 로 잇는 데 필요한 것만 더한다.
--
-- 원칙은 0005 와 같다:
--   · 모든 접근은 서버 라우트의 service_role 로만. RLS 는 켜고 정책은 만들지 않는다(deny-by-default).
--   · 함수는 security invoker, 실행 권한은 service_role 에게만.
--   · 신원(guest id)은 서버가 httpOnly 쿠키에서 읽은 값만 넘어온다.

-- ──────────────────────────────────────────────────────────────
-- 1) trip_comments — 일행끼리 남기는 여행 코멘트
-- ──────────────────────────────────────────────────────────────
-- 작성자 이름은 저장하지 않는다 — 읽을 때 trip_members 의 지금 닉네임을 붙인다.
--   (닉네임을 바꾸면 지난 글도 새 이름으로 보이는 쪽이 "누가 썼는지" 헷갈리지 않는다.)
-- 수정 기능은 없다(1차). 지우기는 행 삭제 — 지운 글을 남겨 둘 이유가 없다.
create table if not exists trip_comments (
  id              uuid primary key default gen_random_uuid(),
  trip_id         uuid not null references trips(id) on delete cascade,
  author_guest_id text,
  author_user_id  uuid references auth.users(id) on delete set null,
  body            text not null,
  created_at      timestamptz not null default now(),

  constraint trip_comments_body_length
    check (char_length(btrim(body)) between 1 and 500),
  constraint trip_comments_author_present
    check (author_guest_id is not null or author_user_id is not null)
);
create index if not exists trip_comments_trip_created_idx
  on trip_comments (trip_id, created_at desc);

alter table trip_comments enable row level security;

-- ──────────────────────────────────────────────────────────────
-- 2) trip_role — 이 게스트가 이 여행에서 무슨 권한인가 (없으면 null)
-- ──────────────────────────────────────────────────────────────
-- 0005 의 save_trip_snapshot 과 같은 판정: trips.owner_guest_id 가 같거나, 일행 기록의 role.
create or replace function trip_role(p_trip_id uuid, p_guest text)
returns text
language sql
stable
security invoker
set search_path = public
as $$
  select case
    when p_guest is null then null
    when exists (select 1 from trips t where t.id = p_trip_id and t.owner_guest_id = p_guest) then 'owner'
    else (select m.role from trip_members m where m.trip_id = p_trip_id and m.guest_id = p_guest)
  end
$$;

-- ──────────────────────────────────────────────────────────────
-- 3) join_trip — 초대 링크(해시)로 참여. 한 트랜잭션.
-- ──────────────────────────────────────────────────────────────
-- 링크를 잠그고(for share) 다시 확인한 뒤 일행 행을 넣거나 갱신한다 — "확인한 순간과
--   넣는 순간 사이에 폐기된" 링크로 들어오는 일을 막는다.
-- 재참여 규칙(memberStore.upsertMember 와 같다):
--   · 닉네임·권한은 들고 온 링크 기준으로 갱신
--   · 단 주최자는 강등되지 않는다(자기 여행의 보기 전용 링크를 눌러 봐도 주인 자리는 그대로)
-- 예외: 'not_found'(그런 링크 없음) · 'gone'(폐기·만료)
create or replace function join_trip(p_token_hash text, p_guest text, p_name text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_inv  trip_invites%rowtype;
  v_role text;
  v_name text;
begin
  if p_guest is null or p_name is null or char_length(btrim(p_name)) = 0 then
    raise exception 'invalid';
  end if;

  select * into v_inv from trip_invites where token_hash = p_token_hash for share;
  if not found then
    raise exception 'not_found';
  end if;
  -- now() 는 트랜잭션 시작 시각이라 잠금을 기다린 사이 만료된 링크를 놓친다 → 지금 시각으로 본다
  if v_inv.revoked_at is not null or (v_inv.expires_at is not null and v_inv.expires_at <= clock_timestamp()) then
    raise exception 'gone';
  end if;

  insert into trip_members (trip_id, display_name, guest_id, role, invite_id, last_seen_at)
  values (v_inv.trip_id, p_name, p_guest, v_inv.role, v_inv.id, now())
  on conflict (trip_id, guest_id) where guest_id is not null
  do update set
    display_name = excluded.display_name,
    role         = case when trip_members.role = 'owner' then 'owner' else excluded.role end,
    invite_id    = excluded.invite_id,
    last_seen_at = now()
  returning role, display_name into v_role, v_name;

  -- 주최자 기록이 trips 에만 있는 경우까지 덮는다(0005 는 둘 다 넣지만 방어적으로).
  if exists (select 1 from trips t where t.id = v_inv.trip_id and t.owner_guest_id = p_guest) then
    update trip_members set role = 'owner'
     where trip_id = v_inv.trip_id and guest_id = p_guest and role <> 'owner';
    v_role := 'owner';
  end if;

  return jsonb_build_object('tripId', v_inv.trip_id, 'role', v_role, 'displayName', v_name);
end;
$$;

-- ──────────────────────────────────────────────────────────────
-- 4) 일행마다 다른 구르미(2026-11-13) — "모양:색". 안 고르면 null(앱이 들어온 순서로 기본값).
-- ──────────────────────────────────────────────────────────────
alter table trip_members add column if not exists gurumi_style text;
do $$ begin
  alter table trip_members add constraint trip_members_gurumi_style_shape
    check (gurumi_style is null or gurumi_style ~ '^[a-z]{2,12}:[a-z]{2,12}$');
exception when duplicate_object then null;
end $$;

revoke all on function trip_role(uuid, text) from public, anon, authenticated;
revoke all on function join_trip(text, text, text) from public, anon, authenticated;
grant execute on function trip_role(uuid, text) to service_role;
grant execute on function join_trip(text, text, text) to service_role;
