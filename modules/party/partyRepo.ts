// [여행루트] 일행 저장소 입구 — 샘플 여행은 메모리 목업, 저장한 여행(uuid)은 Supabase. **서버 전용**.
//
// 왜 입구를 하나로 두나
//   라우트가 "이 여행은 목업인가 DB 인가"를 저마다 판단하면 한 곳만 고쳐지는 날이 온다.
//   라우트는 여기 함수만 부르고, 어느 쪽으로 갈지는 여기서만 정한다.
//
//   · 샘플 여행(mockTrip().id)·새 여행 초안(trip_draft) → 기존 목업 그대로(V5 화면 미리보기용)
//   · uuid → Supabase(0004 테이블 + 0006 함수). 저장소가 연결 안 됐으면 TripStoreError("unconfigured")
//   · 그 밖의 id → 모르는 여행
import type { ActorRef, TripInvite, TripMember, TripRole } from "@/types";
import * as mockInvites from "./inviteStore";
import * as mockMembers from "./memberStore";
import { MOCK_TRIP_TITLES } from "./mockTrips";
import { MOCK_MEMBERS, mockTrip } from "@/modules/trip/mock";
import type { StoredComment } from "./comments";
import {
  dbDeleteComment,
  dbFindComment,
  dbFindInviteByHash,
  dbFindMember,
  dbInsertComment,
  dbInsertInvite,
  dbJoinTrip,
  dbListComments,
  dbListInvites,
  dbListMembers,
  dbRemoveMember,
  dbRevokeInvite,
  dbSetMemberGurumi,
  dbTripRole,
  dbTripTitle,
  partyDbConfigured,
  type CommentRow,
} from "@/lib/partyDb";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TripKind = "mock" | "saved" | "unknown";

export function tripKind(tripId: string): TripKind {
  if (tripId in MOCK_TRIP_TITLES) return "mock";
  if (UUID.test(tripId)) return "saved";
  return "unknown";
}

/** 참여를 마친 사람을 보낼 주소. */
export function tripPath(tripId: string): string {
  const kind = tripKind(tripId);
  if (kind === "saved") return `/trip/${tripId}`;
  // 목업: 새 여행 초안도 샘플 편집기로 보낸다(tripAccess 의 옛 주석 그대로)
  return kind === "mock" ? "/trip/demo" : "/";
}

export async function findTripTitle(tripId: string): Promise<string | null> {
  const kind = tripKind(tripId);
  if (kind === "mock") return MOCK_TRIP_TITLES[tripId] ?? null;
  if (kind === "saved") return dbTripTitle(tripId);
  return null;
}

/** 저장한 여행에서 이 게스트의 권한. 목업 여행에는 쓰지 않는다(tripAccess 가 따로 판정). */
export async function savedTripRole(tripId: string, guestId: string): Promise<TripRole | null> {
  return dbTripRole(tripId, guestId);
}

// ── 초대 링크 ─────────────────────────────────────────────────────

export async function insertInvite(input: mockInvites.InsertInviteInput): Promise<TripInvite> {
  return tripKind(input.tripId) === "saved" ? dbInsertInvite(input) : mockInvites.insertInvite(input);
}

export async function listInvites(tripId: string): Promise<TripInvite[]> {
  return tripKind(tripId) === "saved" ? dbListInvites(tripId) : mockInvites.listInvites(tripId);
}

/**
 * 해시로 링크 찾기. 해시만으로는 어느 여행인지 모르니 **목업 → DB** 순서로 본다.
 * DB 가 연결 안 됐으면 목업에서 못 찾은 링크는 없는 링크다(던지지 않는다 — 도착 화면이 깨지면 안 된다).
 */
export async function findInviteByHash(tokenHash: string): Promise<TripInvite | null> {
  const mock = mockInvites.findInviteByHash(tokenHash);
  if (mock) return mock;
  if (!partyDbConfigured()) return null;
  return dbFindInviteByHash(tokenHash);
}

export async function revokeInvite(tripId: string, inviteId: string): Promise<TripInvite | null> {
  if (tripKind(tripId) === "saved") {
    if (!UUID.test(inviteId)) return null;
    return dbRevokeInvite(tripId, inviteId);
  }
  return mockInvites.revokeInvite(tripId, inviteId);
}

// ── 일행 ──────────────────────────────────────────────────────────

export async function listMembers(tripId: string): Promise<TripMember[]> {
  return tripKind(tripId) === "saved" ? dbListMembers(tripId) : mockMembers.listMembers(tripId);
}

export async function findMember(tripId: string, actor: ActorRef): Promise<TripMember | null> {
  if (tripKind(tripId) === "saved") {
    return actor.kind === "guest" ? dbFindMember(tripId, actor.id) : null;
  }
  return mockMembers.findMember(tripId, actor);
}

/** 나가기. 주최자는 지워지지 않는다(양쪽 모두). 지웠으면 true. */
export async function removeMember(tripId: string, actor: ActorRef): Promise<boolean> {
  if (tripKind(tripId) === "saved") {
    return actor.kind === "guest" ? dbRemoveMember(tripId, actor.id) : false;
  }
  return mockMembers.removeMember(tripId, actor) !== null;
}

/** 내 구르미 바꾸기(2026-11-13). 일행이 아니면 null. */
export async function setMemberGurumi(tripId: string, actor: ActorRef, gurumi: string): Promise<TripMember | null> {
  if (tripKind(tripId) === "saved") {
    return actor.kind === "guest" ? dbSetMemberGurumi(tripId, actor.id, gurumi) : null;
  }
  return mockMembers.setMemberGurumi(tripId, actor, gurumi);
}

/**
 * 초대 링크로 참여. 링크 판정(폐기·만료)은 부르는 라우트가 이미 했지만,
 * 저장한 여행은 DB 함수가 **잠근 채로 한 번 더** 본다(그 사이 폐기된 링크 방지).
 */
export async function joinTrip(input: {
  invite: TripInvite;
  tokenHash: string;
  guestId: string;
  displayName: string;
}): Promise<{ role: TripRole; displayName: string }> {
  if (tripKind(input.invite.tripId) === "saved") {
    const joined = await dbJoinTrip({ tokenHash: input.tokenHash, guestId: input.guestId, displayName: input.displayName });
    return { role: joined.role, displayName: joined.displayName };
  }
  const member = mockMembers.upsertMember({
    tripId: input.invite.tripId,
    actor: { kind: "guest", id: input.guestId },
    displayName: input.displayName,
    role: input.invite.role,
    inviteId: input.invite.id,
  });
  return { role: member.role, displayName: member.displayName };
}

// ── 코멘트 ────────────────────────────────────────────────────────
// 샘플 여행에도 코멘트를 쓸 수 있게 메모리 목업을 둔다 — Supabase 없이 화면을 확인하려고.

/**
 * 샘플 여행에 미리 깔아 두는 코멘트(2026-11-13, 오너: "예시 데이터"). 일행 목업(MOCK_MEMBERS)이 쓴 것처럼.
 * 비어 있으면 "코멘트가 이런 거구나"를 알 수 없어서 넣는다. 시각은 서버가 뜬 시점 기준으로 몇 시간 전.
 */
function sampleComments(now: number = Date.now()): StoredComment[] {
  const tripId = mockTrip().id;
  const [, minyoung, hyunwoo, sua] = MOCK_MEMBERS;
  const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
  return [
    { id: "cmt_sample_1", tripId, author: minyoung.actor, body: "베테랑 칼국수 웨이팅 길대요! 11시 전에 가는 게 좋을 것 같아요 🍜", createdAt: ago(26) },
    { id: "cmt_sample_2", tripId, author: hyunwoo.actor, body: "둘째 날 오목대는 해 질 때 가면 한옥마을 지붕이 다 보여요.\n사진 찍기 딱!", createdAt: ago(20) },
    { id: "cmt_sample_3", tripId, author: sua.actor, body: "저는 보기 전용이지만 응원합니다 ㅎㅎ 남부시장 야시장도 꼭 가 보세요", createdAt: ago(3) },
  ];
}

const BAG = globalThis as unknown as { __tripComments?: StoredComment[] };
const mockComments: StoredComment[] = (BAG.__tripComments ??= sampleComments());

function fromRow(row: CommentRow): StoredComment {
  return {
    id: row.id,
    tripId: row.tripId,
    author: row.authorUserId ? { kind: "user", id: row.authorUserId } : { kind: "guest", id: row.authorGuestId ?? "" },
    body: row.body,
    createdAt: row.createdAt,
  };
}

export async function listComments(tripId: string, limit: number): Promise<StoredComment[]> {
  if (tripKind(tripId) === "saved") return (await dbListComments(tripId, limit)).map(fromRow);
  return mockComments.filter((c) => c.tripId === tripId).slice(-limit);
}

export async function insertComment(input: { tripId: string; author: ActorRef; body: string }): Promise<StoredComment> {
  if (tripKind(input.tripId) === "saved") {
    if (input.author.kind !== "guest") throw new Error("로그인 사용자 코멘트는 아직 없다");
    return fromRow(await dbInsertComment({ tripId: input.tripId, guestId: input.author.id, body: input.body }));
  }
  const comment: StoredComment = {
    id: `cmt_${crypto.randomUUID()}`,
    tripId: input.tripId,
    author: input.author,
    body: input.body,
    createdAt: new Date().toISOString(),
  };
  mockComments.push(comment);
  return comment;
}

export async function findComment(tripId: string, commentId: string): Promise<StoredComment | null> {
  if (tripKind(tripId) === "saved") {
    if (!UUID.test(commentId)) return null;
    const row = await dbFindComment(tripId, commentId);
    return row ? fromRow(row) : null;
  }
  return mockComments.find((c) => c.tripId === tripId && c.id === commentId) ?? null;
}

export async function deleteComment(tripId: string, commentId: string): Promise<boolean> {
  if (tripKind(tripId) === "saved") return dbDeleteComment(tripId, commentId);
  const i = mockComments.findIndex((c) => c.tripId === tripId && c.id === commentId);
  if (i < 0) return false;
  mockComments.splice(i, 1);
  return true;
}

/** 테스트용. */
export function resetMockComments(withSamples = false): void {
  mockComments.length = 0;
  if (withSamples) mockComments.push(...sampleComments());
}
