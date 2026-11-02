// [여행루트] 일행 저장소 — 참여·재참여·나가기. (V5-c)
//
// 고정해 두려는 것 (0004 스키마가 걸어 둔 제약과 같아야 하는 것들):
//   ① (trip_id, guest_id) unique — 같은 사람이 두 번 들어와도 줄이 하나다
//   ② 재참여하면 **링크가 준 권한**으로 갱신된다
//   ③ 단 주최자는 강등되지 않는다 (자기 여행의 보기 링크를 눌러 봐도 주인이다)
//   ④ 주최자는 나갈 수 없다 — 주인 없는 여행이 남는다
import { beforeEach, describe, expect, it } from "vitest";
import {
  findMember,
  listMembers,
  removeMember,
  resetMembers,
  upsertMember,
} from "@/modules/party/memberStore";
import { MOCK_MEMBERS, mockTrip } from "@/modules/trip/mock";
import type { ActorRef } from "@/types";

const TRIP = mockTrip().id;
const OTHER_TRIP = "trip_draft";
const newcomer: ActorRef = { kind: "guest", id: "g_" + "ab".repeat(16) };

/** 고정 시각 — joinedAt 비교가 "방금"에 흔들리지 않게 한다. */
const at = (iso: string) => () => Date.parse(iso);

beforeEach(() => resetMembers());

describe("씨앗", () => {
  it("샘플 여행에는 목업 일행이 미리 들어가 있다", () => {
    expect(listMembers(TRIP)).toHaveLength(MOCK_MEMBERS.length);
  });

  it("주최자가 맨 위다", () => {
    expect(listMembers(TRIP)[0].role).toBe("owner");
  });

  it("주최자 다음은 들어온 순서(가입 오래된 순)다", () => {
    const rest = listMembers(TRIP).slice(1);
    const sorted = [...rest].sort((a, b) =>
      a.joinedAt.localeCompare(b.joinedAt),
    );
    expect(rest.map((m) => m.id)).toEqual(sorted.map((m) => m.id));
  });

  it("새로 만든 여행에는 아무도 없다 — 첫 일행은 진짜 사람이어야 한다", () => {
    expect(listMembers(OTHER_TRIP)).toEqual([]);
  });

  it("초기화하면 씨앗 상태로 되돌아온다", () => {
    upsertMember({
      tripId: TRIP,
      actor: newcomer,
      displayName: "새 사람",
      role: "editor",
    });
    resetMembers();
    expect(listMembers(TRIP)).toHaveLength(MOCK_MEMBERS.length);
  });
});

describe("upsertMember", () => {
  it("처음 들어오면 줄이 하나 늘어난다", () => {
    const before = listMembers(TRIP).length;
    const member = upsertMember({
      tripId: TRIP,
      actor: newcomer,
      displayName: "민수",
      role: "viewer",
      inviteId: "inv_1",
    });
    expect(listMembers(TRIP)).toHaveLength(before + 1);
    expect(member.displayName).toBe("민수");
    expect(member.role).toBe("viewer");
  });

  it("같은 사람이 다시 들어오면 줄이 늘지 않는다 (trip_members_trip_guest_unique)", () => {
    upsertMember({
      tripId: TRIP,
      actor: newcomer,
      displayName: "민수",
      role: "viewer",
    });
    const after = listMembers(TRIP).length;
    upsertMember({
      tripId: TRIP,
      actor: newcomer,
      displayName: "민수",
      role: "viewer",
    });
    expect(listMembers(TRIP)).toHaveLength(after);
  });

  it("재참여하면 닉네임과 권한이 링크 기준으로 갱신된다", () => {
    upsertMember({
      tripId: TRIP,
      actor: newcomer,
      displayName: "민수",
      role: "viewer",
    });
    const again = upsertMember({
      tripId: TRIP,
      actor: newcomer,
      displayName: "민수2",
      role: "editor",
    });
    expect(again.displayName).toBe("민수2");
    expect(again.role).toBe("editor");
  });

  it("주최자는 강등되지 않는다 — 자기 여행의 보기 링크를 눌러도 주인이다", () => {
    const owner = MOCK_MEMBERS[0];
    const again = upsertMember({
      tripId: TRIP,
      actor: owner.actor,
      displayName: owner.displayName,
      role: "viewer",
    });
    expect(again.role).toBe("owner");
  });

  it("처음 참여한 시각은 재참여로 바뀌지 않는다", () => {
    const first = upsertMember(
      { tripId: TRIP, actor: newcomer, displayName: "민수", role: "editor" },
      at("2026-11-01T00:00:00.000Z"),
    );
    const second = upsertMember(
      { tripId: TRIP, actor: newcomer, displayName: "민수", role: "editor" },
      at("2026-11-05T00:00:00.000Z"),
    );
    expect(second.joinedAt).toBe(first.joinedAt);
  });

  it("여행이 다르면 다른 사람 취급이다 — 권한은 여행마다 따로다", () => {
    upsertMember({
      tripId: TRIP,
      actor: newcomer,
      displayName: "민수",
      role: "viewer",
    });
    upsertMember({
      tripId: OTHER_TRIP,
      actor: newcomer,
      displayName: "민수",
      role: "editor",
    });
    expect(findMember(TRIP, newcomer)?.role).toBe("viewer");
    expect(findMember(OTHER_TRIP, newcomer)?.role).toBe("editor");
  });

  it("로그인 사용자도 같은 규칙으로 들어간다 (V4 대비)", () => {
    const user: ActorRef = { kind: "user", id: "uuid-1" };
    const member = upsertMember({
      tripId: TRIP,
      actor: user,
      displayName: "지현",
      role: "editor",
    });
    expect(member.actor).toEqual(user);
    expect(findMember(TRIP, user)?.id).toBe(member.id);
  });

  it("id 가 같아도 user 와 guest 는 다른 사람이다", () => {
    upsertMember({
      tripId: TRIP,
      actor: { kind: "guest", id: "x" },
      displayName: "게스트",
      role: "editor",
    });
    expect(findMember(TRIP, { kind: "user", id: "x" })).toBeNull();
  });
});

describe("findMember", () => {
  it("일행이 아니면 null — 권한 판정의 바닥이다", () => {
    expect(findMember(TRIP, newcomer)).toBeNull();
  });

  it("모르는 여행이면 null", () => {
    expect(findMember("trip_nope", MOCK_MEMBERS[1].actor)).toBeNull();
  });
});

describe("removeMember", () => {
  it("나가면 목록에서 사라진다", () => {
    const friend = MOCK_MEMBERS[1].actor;
    expect(removeMember(TRIP, friend)?.actor).toEqual(friend);
    expect(findMember(TRIP, friend)).toBeNull();
  });

  it("주최자는 나갈 수 없다", () => {
    const owner = MOCK_MEMBERS[0].actor;
    expect(removeMember(TRIP, owner)).toBeNull();
    expect(findMember(TRIP, owner)).not.toBeNull();
  });

  it("없던 사람을 내보내도 터지지 않는다", () => {
    expect(removeMember(TRIP, newcomer)).toBeNull();
  });

  it("남의 여행에서는 지워지지 않는다", () => {
    const friend = MOCK_MEMBERS[1].actor;
    expect(removeMember(OTHER_TRIP, friend)).toBeNull();
    expect(findMember(TRIP, friend)).not.toBeNull();
  });

  it("나간 뒤 다시 들어오면 새 줄이다 (가입 시각이 다시 찍힌다)", () => {
    const friend = MOCK_MEMBERS[1];
    const before = findMember(TRIP, friend.actor)?.joinedAt;
    removeMember(TRIP, friend.actor);
    const again = upsertMember(
      {
        tripId: TRIP,
        actor: friend.actor,
        displayName: friend.displayName,
        role: "editor",
      },
      at("2026-11-10T00:00:00.000Z"),
    );
    expect(again.joinedAt).not.toBe(before);
    expect(again.joinedAt).toBe("2026-11-10T00:00:00.000Z");
  });
});
