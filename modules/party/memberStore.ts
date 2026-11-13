// [여행루트] 일행 저장소 — **목업(메모리)**. (V5-c)
//
// ⚠️ 서버 전용. 클라이언트 컴포넌트에서 import 하면 안 된다(§6-7).
//
// inviteStore.ts 와 같은 방식이다: Supabase 가 없는 동안 **그 테이블이 할 일의 모양만**
//   메모리로 흉내 낸다. V4 에서 바뀌는 건 이 파일 안쪽뿐이고, 함수 넷의 뜻이
//   0004 스키마의 trip_members 와 1:1 이다:
//     upsertMember → insert … on conflict (trip_id, guest_id) do update
//     listMembers  → select * from trip_members where trip_id = $1 order by joined_at
//     findMember   → select * from trip_members where trip_id = $1 and guest_id = $2
//     removeMember → delete from trip_members where trip_id = $1 and guest_id = $2
//
// 스키마에서 그대로 가져오는 규칙:
//   · (trip_id, guest_id) 는 unique — 같은 사람이 두 번 들어와도 줄이 하나다
//   · user_id / guest_id 중 **하나는 반드시 있어야 한다**(trip_members_identity_present)
//   · role 은 owner/editor/viewer 셋뿐(trip_members_role_valid)
import type { ActorRef, TripMember, TripRole } from "@/types";
import { sameActor } from "./identity";
import { MOCK_MEMBERS, mockTrip } from "@/modules/trip/mock";

/** 저장되는 행. 스키마의 trip_members 한 줄과 같다. */
interface MemberRow {
  id: string;
  tripId: string;
  displayName: string;
  userId: string | null;
  guestId: string | null;
  role: TripRole;
  inviteId: string | null;
  joinedAt: string;
  lastSeenAt: string | null;
  gurumi: string | null;
}

/**
 * inviteStore 와 같은 이유로 globalThis 에 건다 — dev 서버가 파일 저장마다 모듈을
 * 다시 평가해도 참여해 둔 사람이 사라지지 않아야 한다(모듈 지역변수면 매번 초기화된다).
 */
const BAG = globalThis as unknown as { __tripMembers?: MemberRow[] };

/**
 * 샘플 여행에는 일행이 **미리 들어가 있다.**
 *
 * 왜 비워 두지 않나: 목록이 비어 있으면 "일행 목록"과 "투표자 표시"가 둘 다 빈 화면이라
 *   만든 사람도 오너도 그 기능이 도는지 알 수 없다. 샘플 여행의 방문지에는 이미
 *   투표가 들어가 있으므로(mock.ts), 그 사람들이 목록에도 있어야 앞뒤가 맞는다.
 *   거꾸로 **새로 만든 여행(trip_draft)에는 아무도 넣지 않는다** — 거기서 생기는
 *   첫 일행은 초대 링크로 들어온 진짜 사람이어야 한다.
 */
function seedRows(): MemberRow[] {
  const tripId = mockTrip().id;
  return MOCK_MEMBERS.map((m, i) => ({
    id: `mem_seed_${i + 1}`,
    tripId,
    displayName: m.displayName,
    userId: m.actor.kind === "user" ? m.actor.id : null,
    guestId: m.actor.kind === "guest" ? m.actor.id : null,
    role: m.role,
    inviteId: null,
    // 가입 순서가 보이도록 하루씩 벌려 둔다. 목록 정렬이 도는지 눈으로 확인된다.
    joinedAt: new Date(Date.UTC(2026, 9, 29 + i)).toISOString(),
    lastSeenAt: null,
    gurumi: null,
  }));
}

const rows: MemberRow[] = (BAG.__tripMembers ??= seedRows());

/** 행 → 화면·API 가 쓰는 형태. */
function toMember(row: MemberRow): TripMember {
  return {
    id: row.id,
    tripId: row.tripId,
    displayName: row.displayName,
    actor: row.userId
      ? { kind: "user", id: row.userId }
      : { kind: "guest", id: row.guestId as string },
    role: row.role,
    joinedAt: row.joinedAt,
    gurumi: row.gurumi,
  };
}

/** 이 행이 그 사람인가 — user/guest 를 한 군데서만 비교한다. */
function isActor(row: MemberRow, actor: ActorRef): boolean {
  return sameActor(toMember(row).actor, actor);
}

export interface UpsertMemberInput {
  tripId: string;
  actor: ActorRef;
  displayName: string;
  role: TripRole;
  /** 어느 링크로 들어왔는지. 직접 만든 여행이면 null. */
  inviteId?: string | null;
}

/**
 * 참여(또는 재참여). 이미 있는 사람이면 **줄을 새로 만들지 않고 갱신**한다 —
 *   스키마의 (trip_id, guest_id) unique 가 하는 일을 그대로 흉내 낸다.
 *
 * 설계 결정 ① **재참여하면 닉네임과 권한이 링크 기준으로 갱신된다.** 편집 링크를 받아
 *   다시 들어왔는데 보기 전용으로 남아 있으면 "링크를 줬는데 왜 안 되냐"가 된다.
 *   권한의 근거는 들고 온 링크지 지난번 기록이 아니다.
 *
 * 설계 결정 ② 단, **주최자는 강등되지 않는다.** 오너가 자기 여행의 보기 전용 링크를
 *   눌러 보는 일은 흔한데(링크가 제대로 되는지 확인), 그걸로 자기 여행의 주인 자리를
 *   잃으면 되돌릴 방법이 없다. 초대 링크로 owner 를 **줄** 수 없게 막아 둔 것과
 *   짝이 되는 규칙이다(INVITABLE_ROLES).
 */
export function upsertMember(
  input: UpsertMemberInput,
  now: () => number = Date.now,
): TripMember {
  const at = new Date(now()).toISOString();
  const existing = rows.find(
    (r) => r.tripId === input.tripId && isActor(r, input.actor),
  );

  if (existing) {
    existing.displayName = input.displayName;
    if (existing.role !== "owner") existing.role = input.role;
    if (input.inviteId !== undefined) existing.inviteId = input.inviteId;
    existing.lastSeenAt = at;
    return toMember(existing);
  }

  const row: MemberRow = {
    id: `mem_${crypto.randomUUID()}`,
    tripId: input.tripId,
    displayName: input.displayName,
    userId: input.actor.kind === "user" ? input.actor.id : null,
    guestId: input.actor.kind === "guest" ? input.actor.id : null,
    role: input.role,
    inviteId: input.inviteId ?? null,
    joinedAt: at,
    lastSeenAt: at,
    gurumi: null,
  };
  rows.push(row);
  return toMember(row);
}

/**
 * 이 여행의 일행 전부. **주최자가 맨 위**, 나머지는 들어온 순서.
 *
 * 최신순이 아닌 이유(초대 링크 목록과 다르다): 링크는 "방금 만든 걸 복사"하는 화면이라
 *   최신이 위여야 하지만, 일행 목록은 **누가 있는지 훑는** 화면이다. 사람이 들어올 때마다
 *   순서가 뒤집히면 어제 본 자리에 다른 사람이 있다.
 */
export function listMembers(tripId: string): TripMember[] {
  return rows
    .filter((r) => r.tripId === tripId)
    .sort((a, b) => {
      if (a.role === "owner" && b.role !== "owner") return -1;
      if (b.role === "owner" && a.role !== "owner") return 1;
      return a.joinedAt.localeCompare(b.joinedAt);
    })
    .map(toMember);
}

/** 이 사람이 이 여행의 일행인가. 아니면 null — 권한 판정의 바닥이다. */
export function findMember(
  tripId: string,
  actor: ActorRef,
): TripMember | null {
  const row = rows.find((r) => r.tripId === tripId && isActor(r, actor));
  return row ? toMember(row) : null;
}

/**
 * 나가기. 없던 사람이면 null.
 *
 * 주최자는 **나갈 수 없다**(여기서 막지 않고 호출한 라우트가 막는다 — 이유를 사람 말로
 *   돌려줘야 하기 때문이다). 저장소는 "주인 없는 여행"이 만들어지는 것만 막는다.
 */
export function removeMember(
  tripId: string,
  actor: ActorRef,
): TripMember | null {
  const i = rows.findIndex((r) => r.tripId === tripId && isActor(r, actor));
  if (i < 0) return null;
  if (rows[i].role === "owner") return null;
  return toMember(rows.splice(i, 1)[0]);
}

/** 내 구르미 바꾸기(2026-11-13). 일행이 아니면 null. 스타일 검사는 부르는 쪽(라우트)이 한다. */
export function setMemberGurumi(tripId: string, actor: ActorRef, gurumi: string): TripMember | null {
  const row = rows.find((r) => r.tripId === tripId && isActor(r, actor));
  if (!row) return null;
  row.gurumi = gurumi;
  return toMember(row);
}

/** 테스트·목업 초기화용. 운영 코드에서 부를 일은 없다. */
export function resetMembers(): void {
  rows.length = 0;
  rows.push(...seedRows());
}
