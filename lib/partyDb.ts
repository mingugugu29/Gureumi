// [여행루트] 일행(초대·참여·일행 목록·코멘트) — Supabase(0004 테이블 + 0006 함수) 쪽. **서버 전용**.
//
// ⚠️ service_role 을 쓴다. 클라이언트 컴포넌트에서 import 하면 안 된다.
// 권한 판정은 여기서 하지 않는다 — 부르는 라우트가 tripAccess 로 먼저 본다.
//   여기 함수들은 "그 판정을 통과한 요청을 DB 에 옮기는" 일만 한다.
//   단, 남의 여행 행을 건드리지 않도록 **모든 쓰기에 trip_id 조건을 같이 건다.**
import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "./supabase";
import { TripStoreError } from "./tripStore";
import type { TripInvite, TripMember, TripRole } from "@/types";

function client(): SupabaseClient {
  try {
    return serverClient();
  } catch {
    throw new TripStoreError("unconfigured");
  }
}

function failed(message: string): TripStoreError {
  for (const code of ["forbidden", "not_found", "conflict"] as const) {
    if (message.includes(code)) return new TripStoreError(code);
  }
  return new TripStoreError("failed", message);
}

/** 저장소가 연결돼 있는가 — 목업으로 떨어질지 정할 때 쓴다(던지지 않는다). */
export function partyDbConfigured(): boolean {
  try {
    serverClient();
    return true;
  } catch {
    return false;
  }
}

// ── 여행 ──────────────────────────────────────────────────────────

export async function dbTripTitle(tripId: string): Promise<string | null> {
  const { data, error } = await client().from("trips").select("title").eq("id", tripId).maybeSingle();
  if (error) throw failed(error.message);
  return (data?.title as string | undefined) ?? null;
}

export async function dbTripRole(tripId: string, guestId: string): Promise<TripRole | null> {
  const { data, error } = await client().rpc("trip_role", { p_trip_id: tripId, p_guest: guestId });
  if (error) throw failed(error.message);
  return data === "owner" || data === "editor" || data === "viewer" ? data : null;
}

// ── 초대 링크 ─────────────────────────────────────────────────────

interface InviteRow {
  id: string;
  trip_id: string;
  role: "editor" | "viewer";
  label: string | null;
  created_at: string;
  expires_at: string | null;
  revoked_at: string | null;
}

const INVITE_COLUMNS = "id, trip_id, role, label, created_at, expires_at, revoked_at";

/** 해시는 고르지도 내보내지도 않는다(inviteStore 와 같은 규칙). */
function toInvite(row: InviteRow): TripInvite {
  return {
    id: row.id,
    tripId: row.trip_id,
    role: row.role,
    label: row.label,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    token: null,
  };
}

export async function dbInsertInvite(input: {
  tripId: string;
  tokenHash: string;
  role: "editor" | "viewer";
  label: string | null;
  expiresAt: string | null;
}): Promise<TripInvite> {
  const { data, error } = await client()
    .from("trip_invites")
    .insert({
      trip_id: input.tripId,
      token_hash: input.tokenHash,
      role: input.role,
      label: input.label,
      expires_at: input.expiresAt,
    })
    .select(INVITE_COLUMNS)
    .single();
  if (error) throw failed(error.message);
  return toInvite(data as InviteRow);
}

export async function dbListInvites(tripId: string): Promise<TripInvite[]> {
  const { data, error } = await client()
    .from("trip_invites")
    .select(INVITE_COLUMNS)
    .eq("trip_id", tripId)
    .order("created_at", { ascending: false });
  if (error) throw failed(error.message);
  return ((data ?? []) as InviteRow[]).map(toInvite);
}

export async function dbFindInviteByHash(tokenHash: string): Promise<TripInvite | null> {
  const { data, error } = await client()
    .from("trip_invites")
    .select(INVITE_COLUMNS)
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw failed(error.message);
  return data ? toInvite(data as InviteRow) : null;
}

/** 폐기. 이미 폐기된 링크는 시각을 덮어쓰지 않는다 — 처음 끊은 시점이 기록이다. */
export async function dbRevokeInvite(tripId: string, inviteId: string): Promise<TripInvite | null> {
  const db = client();
  const { error } = await db
    .from("trip_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("trip_id", tripId)
    .is("revoked_at", null);
  if (error) throw failed(error.message);
  const { data, error: readError } = await db
    .from("trip_invites")
    .select(INVITE_COLUMNS)
    .eq("id", inviteId)
    .eq("trip_id", tripId)
    .maybeSingle();
  if (readError) throw failed(readError.message);
  return data ? toInvite(data as InviteRow) : null;
}

// ── 일행 ──────────────────────────────────────────────────────────

interface MemberRow {
  id: string;
  trip_id: string;
  display_name: string;
  user_id: string | null;
  guest_id: string | null;
  role: TripRole;
  joined_at: string;
  gurumi_style: string | null;
}

const MEMBER_COLUMNS = "id, trip_id, display_name, user_id, guest_id, role, joined_at, gurumi_style";

function toMember(row: MemberRow): TripMember {
  return {
    id: row.id,
    tripId: row.trip_id,
    displayName: row.display_name,
    actor: row.user_id ? { kind: "user", id: row.user_id } : { kind: "guest", id: row.guest_id as string },
    role: row.role,
    joinedAt: row.joined_at,
    gurumi: row.gurumi_style,
  };
}

/** 주최자가 맨 위, 나머지는 들어온 순서(memberStore.listMembers 와 같은 정렬). */
export async function dbListMembers(tripId: string): Promise<TripMember[]> {
  const { data, error } = await client()
    .from("trip_members")
    .select(MEMBER_COLUMNS)
    .eq("trip_id", tripId)
    .order("joined_at", { ascending: true })
    // 같은 시각에 들어온 두 사람의 순서가 요청마다 바뀌면 기본 구르미도 바뀐다 → id 로 한 번 더 고정
    .order("id", { ascending: true });
  if (error) throw failed(error.message);
  const rows = (data ?? []) as MemberRow[];
  return rows
    .filter((r) => r.user_id || r.guest_id)
    .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"))
    .map(toMember);
}

export async function dbFindMember(tripId: string, guestId: string): Promise<TripMember | null> {
  const { data, error } = await client()
    .from("trip_members")
    .select(MEMBER_COLUMNS)
    .eq("trip_id", tripId)
    .eq("guest_id", guestId)
    .maybeSingle();
  if (error) throw failed(error.message);
  return data ? toMember(data as MemberRow) : null;
}

/** 내 구르미 바꾸기. 내 행만(trip_id + guest_id). 바뀐 행이 없으면 null. */
export async function dbSetMemberGurumi(tripId: string, guestId: string, gurumi: string): Promise<TripMember | null> {
  const { data, error } = await client()
    .from("trip_members")
    .update({ gurumi_style: gurumi })
    .eq("trip_id", tripId)
    .eq("guest_id", guestId)
    .select(MEMBER_COLUMNS)
    .maybeSingle();
  if (error) throw failed(error.message);
  return data ? toMember(data as MemberRow) : null;
}

/** 나가기. 주최자 행은 지우지 않는다(주인 없는 여행 방지). 지운 행이 없으면 false. */
export async function dbRemoveMember(tripId: string, guestId: string): Promise<boolean> {
  const { data, error } = await client()
    .from("trip_members")
    .delete()
    .eq("trip_id", tripId)
    .eq("guest_id", guestId)
    .neq("role", "owner")
    .select("id");
  if (error) throw failed(error.message);
  return (data ?? []).length > 0;
}

/** 초대 링크로 참여. 'gone'(폐기·만료)·'not_found' 는 TripStoreError 로 바뀌어 나간다. */
export async function dbJoinTrip(input: {
  tokenHash: string;
  guestId: string;
  displayName: string;
}): Promise<{ tripId: string; role: TripRole; displayName: string }> {
  const { data, error } = await client().rpc("join_trip", {
    p_token_hash: input.tokenHash,
    p_guest: input.guestId,
    p_name: input.displayName,
  });
  if (error) {
    if (error.message.includes("gone")) throw new TripStoreError("not_found", "gone");
    throw failed(error.message);
  }
  return data as { tripId: string; role: TripRole; displayName: string };
}

// ── 코멘트 ────────────────────────────────────────────────────────

export interface CommentRow {
  id: string;
  tripId: string;
  authorGuestId: string | null;
  authorUserId: string | null;
  body: string;
  createdAt: string;
}

interface DbCommentRow {
  id: string;
  trip_id: string;
  author_guest_id: string | null;
  author_user_id: string | null;
  body: string;
  created_at: string;
}

const COMMENT_COLUMNS = "id, trip_id, author_guest_id, author_user_id, body, created_at";

function toComment(row: DbCommentRow): CommentRow {
  return {
    id: row.id,
    tripId: row.trip_id,
    authorGuestId: row.author_guest_id,
    authorUserId: row.author_user_id,
    body: row.body,
    createdAt: row.created_at,
  };
}

/** 최근 limit 개. 돌려줄 때는 **오래된 것 → 새 것** 순서(대화처럼 아래로 쌓인다). */
export async function dbListComments(tripId: string, limit: number): Promise<CommentRow[]> {
  const { data, error } = await client()
    .from("trip_comments")
    .select(COMMENT_COLUMNS)
    .eq("trip_id", tripId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw failed(error.message);
  return ((data ?? []) as DbCommentRow[]).map(toComment).reverse();
}

export async function dbInsertComment(input: { tripId: string; guestId: string; body: string }): Promise<CommentRow> {
  const { data, error } = await client()
    .from("trip_comments")
    .insert({ trip_id: input.tripId, author_guest_id: input.guestId, body: input.body })
    .select(COMMENT_COLUMNS)
    .single();
  if (error) throw failed(error.message);
  return toComment(data as DbCommentRow);
}

export async function dbFindComment(tripId: string, commentId: string): Promise<CommentRow | null> {
  const { data, error } = await client()
    .from("trip_comments")
    .select(COMMENT_COLUMNS)
    .eq("trip_id", tripId)
    .eq("id", commentId)
    .maybeSingle();
  if (error) throw failed(error.message);
  return data ? toComment(data as DbCommentRow) : null;
}

export async function dbDeleteComment(tripId: string, commentId: string): Promise<boolean> {
  const { data, error } = await client()
    .from("trip_comments")
    .delete()
    .eq("trip_id", tripId)
    .eq("id", commentId)
    .select("id");
  if (error) throw failed(error.message);
  return (data ?? []).length > 0;
}
