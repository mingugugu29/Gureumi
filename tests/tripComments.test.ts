import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  COMMENT_MAX,
  LEFT_MEMBER_NAME,
  canDeleteComment,
  commentTimeLabel,
  normalizeCommentBody,
  toCommentViews,
  type StoredComment,
} from "@/modules/party/comments";
import type { ActorRef, TripMember } from "@/types";

// Supabase 는 흉내 낸다 — "저장한 여행(uuid)이면 DB 로, 샘플이면 목업으로" 갈라지는지만 본다.
const calls: Array<{ table?: string; rpc?: string; op: string; args: unknown[] }> = [];
let configured = true;
function chain(table: string) {
  const result = { data: [] as unknown, error: null as null | { message: string } };
  const q: Record<string, unknown> = {};
  for (const op of ["select", "insert", "update", "delete", "eq", "neq", "is", "order", "limit"]) {
    q[op] = (...args: unknown[]) => {
      calls.push({ table, op, args });
      return q;
    };
  }
  q.maybeSingle = async () => ({ data: null, error: null });
  q.single = async () => ({
    data: { id: "00000000-0000-4000-8000-0000000000aa", trip_id: TRIP, role: "editor", label: null, created_at: "2026-11-13T00:00:00Z", expires_at: null, revoked_at: null },
    error: null,
  });
  q.then = (resolve: (v: unknown) => void) => resolve(result);
  return q;
}
vi.mock("@/lib/supabase", () => ({
  serverClient: () => {
    if (!configured) throw new Error("env missing");
    return {
      from: (table: string) => chain(table),
      rpc: async (name: string, args: unknown) => {
        calls.push({ rpc: name, op: "rpc", args: [args] });
        return { data: null, error: null };
      },
    };
  },
}));

const repo = await import("@/modules/party/partyRepo");
const { mockTrip } = await import("@/modules/trip/mock");

const TRIP = "00000000-0000-4000-8000-000000000001";
const me: ActorRef = { kind: "guest", id: "g_me" };
const other: ActorRef = { kind: "guest", id: "g_other" };
const members: TripMember[] = [
  { id: "m1", tripId: TRIP, displayName: "주최자", actor: { kind: "guest", id: "g_owner" }, role: "owner", joinedAt: "x" },
  { id: "m2", tripId: TRIP, displayName: "민영", actor: other, role: "editor", joinedAt: "x" },
];
const comment = (author: ActorRef, id = "c1"): StoredComment => ({ id, tripId: TRIP, author, body: "안녕", createdAt: "2026-11-13T00:00:00Z" });

beforeEach(() => {
  calls.length = 0;
  configured = true;
  repo.resetMockComments();
});

describe("normalizeCommentBody", () => {
  it("trims, keeps line breaks, collapses long blank runs", () => {
    expect(normalizeCommentBody("  a\r\n\n\n\nb  ")).toEqual({ value: "a\n\nb" });
  });
  it("refuses empty, non-string and too long bodies", () => {
    expect("error" in normalizeCommentBody("   ")).toBe(true);
    expect("error" in normalizeCommentBody(3)).toBe(true);
    expect("error" in normalizeCommentBody("x".repeat(COMMENT_MAX + 1))).toBe(true);
    expect(normalizeCommentBody("x".repeat(COMMENT_MAX))).toEqual({ value: "x".repeat(COMMENT_MAX) });
  });
});

describe("canDeleteComment", () => {
  it("lets authors delete their own, owners delete anyone's", () => {
    expect(canDeleteComment(comment(me), me, "viewer")).toBe(true);
    expect(canDeleteComment(comment(other), me, "viewer")).toBe(false);
    expect(canDeleteComment(comment(other), me, "editor")).toBe(false);
    expect(canDeleteComment(comment(other), me, "owner")).toBe(true);
  });
});

describe("toCommentViews", () => {
  it("names authors from the current member list and never leaks ids", () => {
    const views = toCommentViews([comment(other, "a"), comment(me, "b"), comment({ kind: "guest", id: "g_gone" }, "c")], members, me, "editor");
    expect(views.map((v) => v.authorName)).toEqual(["민영", "나", LEFT_MEMBER_NAME]);
    expect(views.map((v) => v.canDelete)).toEqual([false, true, false]);
    expect(JSON.stringify(views)).not.toContain("g_other");
  });

  it("points each comment at its author's member row (null for people who left) — 일행 줄 아래에 붙이려고", () => {
    const views = toCommentViews([comment(other, "a"), comment({ kind: "guest", id: "g_gone" }, "c")], members, me, "editor");
    expect(views[0].authorMemberId).toBe(members.find((m) => m.displayName === "민영")?.id);
    expect(views[1].authorMemberId).toBeNull();
  });
});

describe("commentTimeLabel", () => {
  const at = Date.parse("2026-11-13T00:00:00Z");
  it("reads like a chat time", () => {
    expect(commentTimeLabel("2026-11-13T00:00:00Z", at + 10_000)).toBe("방금");
    expect(commentTimeLabel("2026-11-13T00:00:00Z", at + 5 * 60_000)).toBe("5분 전");
    expect(commentTimeLabel("2026-11-13T00:00:00Z", at + 3 * 3_600_000)).toBe("3시간 전");
    expect(commentTimeLabel("bad", at)).toBe("");
  });
});

describe("partyRepo routing", () => {
  it("tells sample, saved and unknown trips apart and sends people to the right page", () => {
    expect(repo.tripKind(mockTrip().id)).toBe("mock");
    expect(repo.tripKind(TRIP)).toBe("saved");
    expect(repo.tripKind("../etc")).toBe("unknown");
    expect(repo.tripPath(TRIP)).toBe(`/trip/${TRIP}`);
    expect(repo.tripPath(mockTrip().id)).toBe("/trip/demo");
  });

  it("keeps sample-trip comments in memory, scoped by trip", async () => {
    const sample = mockTrip().id;
    const c = await repo.insertComment({ tripId: sample, author: me, body: "좋다" });
    expect(await repo.listComments(sample, 100)).toHaveLength(1);
    expect(await repo.findComment("trip_draft", c.id)).toBeNull();
    expect(await repo.deleteComment("trip_draft", c.id)).toBe(false);
    expect(await repo.deleteComment(sample, c.id)).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("writes saved-trip invites and comments to Supabase, always scoped by trip_id", async () => {
    await repo.insertInvite({ tripId: TRIP, tokenHash: "h", role: "editor", label: null, expiresAt: null });
    expect(calls.some((c) => c.table === "trip_invites" && c.op === "insert")).toBe(true);
    calls.length = 0;
    await repo.deleteComment(TRIP, "00000000-0000-4000-8000-0000000000bb");
    expect(calls.filter((c) => c.table === "trip_comments" && c.op === "eq").map((c) => c.args[0])).toEqual(["trip_id", "id"]);
  });

  it("does not hit the database for malformed saved-trip ids", async () => {
    expect(await repo.findComment(TRIP, "not-a-uuid")).toBeNull();
    expect(await repo.revokeInvite(TRIP, "inv_x")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("treats an unknown invite as missing when Supabase is not connected", async () => {
    configured = false;
    await expect(repo.findInviteByHash("nope")).resolves.toBeNull();
  });

  it("only removes non-owner members of saved trips", async () => {
    await repo.removeMember(TRIP, me);
    expect(calls.find((c) => c.op === "neq")?.args).toEqual(["role", "owner"]);
  });
});

describe("sample comments", () => {
  it("seed the sample trip with comments from its mock members", async () => {
    repo.resetMockComments(true);
    const sample = mockTrip().id;
    const { listMembers } = await import("@/modules/party/memberStore");
    const views = toCommentViews(await repo.listComments(sample, 100), listMembers(sample), me, "owner");
    expect(views.length).toBeGreaterThanOrEqual(3);
    expect(views.map((v) => v.authorName)).toEqual(expect.arrayContaining(["민영", "현우"]));
    expect(views.every((v) => v.canDelete)).toBe(true); // 주최자는 다 지울 수 있다
    repo.resetMockComments();
  });
});

describe("comment author gurumi", () => {
  it("shows each author's own gurumi, or the original one for people who left", () => {
    const withStyle = [{ ...members[0] }, { ...members[1], gurumi: "cat:mint" }];
    const views = toCommentViews([comment(other, "a"), comment({ kind: "guest", id: "gone" }, "b")], withStyle, me, "owner");
    expect(views[0].authorGurumi).toBe("cat:mint");
    expect(views[1].authorGurumi).toBe("jelly:grape");
  });
});
