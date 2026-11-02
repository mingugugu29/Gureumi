import { beforeEach, describe, expect, it } from "vitest";
import {
  findInviteByHash,
  insertInvite,
  listInvites,
  resetInvites,
  revokeInvite,
} from "@/modules/party/inviteStore";

const TRIP = "trip_demo";
const OTHER = "trip_other";

/** 날짜가 다른 두 발급을 만들어 목록 정렬을 확인할 수 있게 한다. */
const T1 = Date.parse("2026-11-01T00:00:00.000Z");
const T2 = Date.parse("2026-11-02T00:00:00.000Z");

function add(
  tripId: string,
  tokenHash: string,
  at: number,
  extra: Partial<Parameters<typeof insertInvite>[0]> = {},
) {
  return insertInvite(
    {
      tripId,
      tokenHash,
      role: "editor",
      label: null,
      expiresAt: null,
      ...extra,
    },
    () => at,
  );
}

beforeEach(() => resetInvites());

describe("발급", () => {
  it("저장한 링크를 해시로 다시 찾을 수 있다", () => {
    const created = add(TRIP, "hash_a", T1);
    expect(findInviteByHash("hash_a")?.id).toBe(created.id);
  });

  it("원문 토큰은 저장소를 통과하지 않는다 — token 은 언제나 null", () => {
    add(TRIP, "hash_a", T1);
    expect(findInviteByHash("hash_a")?.token).toBeNull();
    expect(listInvites(TRIP)[0]?.token).toBeNull();
  });

  it("해시를 응답에 싣지 않는다 — 토큰 복원 단서를 주지 않는다", () => {
    const created = add(TRIP, "hash_a", T1);
    expect(JSON.stringify(created)).not.toContain("hash_a");
  });

  it("발급 시각·조건이 그대로 남는다", () => {
    const created = add(TRIP, "hash_a", T1, {
      role: "viewer",
      label: "카톡방용",
      expiresAt: "2026-12-01T00:00:00.000Z",
    });
    expect(created).toMatchObject({
      tripId: TRIP,
      role: "viewer",
      label: "카톡방용",
      expiresAt: "2026-12-01T00:00:00.000Z",
      revokedAt: null,
      createdAt: new Date(T1).toISOString(),
    });
  });

  it("같은 해시를 두 번 넣으면 던진다(unique 제약)", () => {
    add(TRIP, "hash_a", T1);
    expect(() => add(TRIP, "hash_a", T2)).toThrow(/이미 있는/);
  });

  it("먼저 넣은 행이 덮어쓰이지 않는다", () => {
    const first = add(TRIP, "hash_a", T1);
    try {
      add(OTHER, "hash_a", T2);
    } catch {
      // 위 테스트에서 확인한 예외 — 여기선 남은 행이 그대로인지만 본다
    }
    expect(findInviteByHash("hash_a")).toMatchObject({
      id: first.id,
      tripId: TRIP,
    });
  });
});

describe("목록", () => {
  it("최신순 — 방금 만든 게 맨 위", () => {
    add(TRIP, "old", T1);
    add(TRIP, "new", T2);
    expect(listInvites(TRIP).map((i) => i.createdAt)).toEqual([
      new Date(T2).toISOString(),
      new Date(T1).toISOString(),
    ]);
  });

  it("다른 여행의 링크는 섞이지 않는다", () => {
    add(TRIP, "mine", T1);
    add(OTHER, "theirs", T2);
    expect(listInvites(TRIP).map((i) => i.id)).toHaveLength(1);
    expect(listInvites(OTHER)).toHaveLength(1);
  });

  it("모르는 여행은 빈 목록", () => {
    expect(listInvites("trip_nope")).toEqual([]);
  });
});

describe("조회", () => {
  it("없는 해시는 null", () => {
    expect(findInviteByHash("nope")).toBeNull();
  });
});

describe("폐기", () => {
  it("행을 지우지 않고 revoked_at 을 찍는다 — 기록이 남아야 한다", () => {
    const created = add(TRIP, "hash_a", T1);
    const revoked = revokeInvite(TRIP, created.id, () => T2);
    expect(revoked?.revokedAt).toBe(new Date(T2).toISOString());
    // 목록에도 그대로 남아 있다
    expect(listInvites(TRIP)).toHaveLength(1);
    expect(findInviteByHash("hash_a")?.revokedAt).toBe(
      new Date(T2).toISOString(),
    );
  });

  it("두 번 끊어도 처음 시각을 유지한다", () => {
    const created = add(TRIP, "hash_a", T1);
    revokeInvite(TRIP, created.id, () => T1);
    const again = revokeInvite(TRIP, created.id, () => T2);
    expect(again?.revokedAt).toBe(new Date(T1).toISOString());
  });

  it("다른 여행 id 로는 끊을 수 없다 — 남의 링크를 끊지 못하게", () => {
    const created = add(TRIP, "hash_a", T1);
    expect(revokeInvite(OTHER, created.id, () => T2)).toBeNull();
    expect(findInviteByHash("hash_a")?.revokedAt).toBeNull();
  });

  it("없는 id 는 null", () => {
    expect(revokeInvite(TRIP, "inv_nope")).toBeNull();
  });
});
