// [커뮤니티] 올린 루트·사진 — Supabase(0009) 쪽. **서버 전용** (service_role). (2026-11-17)
//
// 권한 판정은 SQL 함수(create_shared_route)와 부르는 라우트가 한다. 여기서는 옮기기만 하되,
//   쓰기·지우기에는 항상 작성자 조건을 같이 건다 — 남의 글·사진을 건드리는 길을 만들지 않는다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "./supabase";
import { TripStoreError } from "./tripStore";
import { PHOTO_BUCKET, type CleanPost, type SharedRouteView } from "@/modules/community/post";

export type CommunityErrorCode =
  | "unconfigured"
  | "not_found"
  | "forbidden"
  | "empty"
  | "bad_route"
  | "bad_photos"
  | "too_many"
  | "failed";

export class CommunityError extends Error {
  constructor(
    readonly code: CommunityErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
  }
}

function client(): SupabaseClient {
  try {
    return serverClient();
  } catch {
    throw new CommunityError("unconfigured");
  }
}

function failed(message: string): CommunityError {
  for (const code of ["not_found", "forbidden", "empty", "bad_route", "bad_photos", "too_many"] as const) {
    if (message.includes(code)) return new CommunityError(code);
  }
  // 0009 를 아직 안 넣은 DB — 함수·테이블이 없다는 오류는 "준비 전"으로 본다
  if (/does not exist|could not find|schema cache|PGRST20[0-9]/i.test(message)) {
    return new CommunityError("unconfigured", message);
  }
  return new CommunityError("failed", message);
}

/** 기존 저장소 오류(TripStoreError)와 섞여 들어와도 같은 코드로. */
export function toCommunityError(error: unknown): CommunityError {
  if (error instanceof CommunityError) return error;
  if (error instanceof TripStoreError && error.code === "unconfigured") return new CommunityError("unconfigured");
  return new CommunityError("failed", error instanceof Error ? error.message : String(error));
}

function publicUrl(sb: SupabaseClient, path: string): string {
  return sb.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

// ── 사진 ─────────────────────────────────────────────────────────

/** 안 붙은 채 이보다 오래된 사진은 버린다(올리다 그만둔 것). */
export const UNATTACHED_TTL_MS = 6 * 60 * 60 * 1000;
/** 한 사람이 동시에 들고 있을 수 있는 "안 붙은 사진" 수 — 글 2개 분량. 남용 상한. */
export const UNATTACHED_MAX = 12;

/** 이 사람의 오래된 안 붙은 사진을 지우고, 남은 안 붙은 사진 수를 돌려준다. */
export async function sweepMyUnattached(author: string, now: number = Date.now()): Promise<number> {
  const sb = client();
  const { data, error } = await sb
    .from("community_photos")
    .select("path, created_at")
    .eq("author_guest_id", author)
    .is("route_id", null);
  if (error) throw failed(error.message);
  const rows = (data ?? []) as { path: string; created_at: string }[];
  const stale = rows.filter((r) => now - new Date(r.created_at).getTime() > UNATTACHED_TTL_MS).map((r) => r.path);
  let removed = 0;
  if (stale.length > 0) {
    // 🔒 줄을 **먼저, 조건부로** 지운다(Codex 결과 검증). 그 사이 글에 붙은 사진(route_id 생김)은 안 지워진다 →
    //   지워진 줄의 파일만 지운다. 파일 삭제가 실패하면 주인 없는 파일이 남지만, 올린 글의 사진이 사라지지는 않는다.
    const { data: gone, error: delErr } = await sb
      .from("community_photos")
      .delete()
      .in("path", stale)
      .eq("author_guest_id", author)
      .is("route_id", null)
      .select("path");
    if (delErr) throw failed(delErr.message);
    const paths = ((gone ?? []) as { path: string }[]).map((g) => g.path);
    if (paths.length > 0) {
      const { error: rmErr } = await sb.storage.from(PHOTO_BUCKET).remove(paths);
      if (rmErr) console.error("[community] 사진 파일 정리 실패", rmErr.message);
    }
    removed = paths.length;
  }
  return rows.length - removed;
}

/** 사진 한 장을 버킷에 올리고 "안 붙음"으로 기록한다. */
export async function uploadPhoto(input: {
  author: string;
  path: string;
  bytes: Uint8Array;
  contentType: string;
}): Promise<{ path: string; url: string }> {
  const sb = client();
  const { error: upErr } = await sb.storage
    .from(PHOTO_BUCKET)
    .upload(input.path, input.bytes, { contentType: input.contentType, upsert: false, cacheControl: "31536000" });
  if (upErr) throw failed(upErr.message);
  const { error } = await sb.from("community_photos").insert({ path: input.path, author_guest_id: input.author });
  if (error) {
    // 기록을 못 남기면 주인 없는 파일이 된다 — 바로 지운다
    await sb.storage.from(PHOTO_BUCKET).remove([input.path]);
    throw failed(error.message);
  }
  return { path: input.path, url: publicUrl(sb, input.path) };
}

/** 올리다 뺀 사진 — 내 것이고 아직 안 붙은 것만 지운다. */
export async function deleteMyUnattachedPhoto(author: string, path: string): Promise<boolean> {
  const sb = client();
  // 🔒 확인·삭제를 한 문장으로(Codex 결과 검증): 글 올리기(create_shared_route)가 이 줄을 잠그고 붙이는 중이면
  //   이 delete 는 기다렸다가, 붙은 뒤에는 route_id 조건에 걸려 아무것도 안 지운다 → 올린 글의 사진은 안전하다.
  const { data, error } = await sb
    .from("community_photos")
    .delete()
    .eq("path", path)
    .eq("author_guest_id", author)
    .is("route_id", null)
    .select("path");
  if (error) throw failed(error.message);
  if (!data || data.length === 0) return false;
  const { error: rmErr } = await sb.storage.from(PHOTO_BUCKET).remove([path]);
  if (rmErr) console.error("[community] 사진 파일 삭제 실패", rmErr.message);
  return true;
}

// ── 글 ───────────────────────────────────────────────────────────

/** 올리는 장소 한 곳 — 0005 저장 본문과 같은 모양(place_id·분류·좌표 + 30일 표시 정보). */
export interface SharedStopInput {
  placeId: string;
  category: string;
  lat: number;
  lng: number;
  display: Record<string, unknown> | null;
}

export async function createSharedRoute(input: {
  author: string;
  post: CleanPost;
  days: SharedStopInput[][];
  photos: string[];
}): Promise<string> {
  const { data, error } = await client().rpc("create_shared_route", {
    p_actor: input.author,
    p_post: { ...input.post, days: input.days, photos: input.photos },
  });
  if (error) throw failed(error.message);
  return data as string;
}

interface ListRow extends Omit<SharedRouteView, "photos"> {
  photos: string[];
}

export async function listSharedRoutes(
  viewer: string | null,
  limit: number,
  onlyMine = false,
): Promise<SharedRouteView[]> {
  const sb = client(); // 미연결이면 여기서 unconfigured — "내 글 없음"으로 속이지 않게
  if (onlyMine && !viewer) return [];
  const { data, error } = await sb.rpc("list_shared_routes", { p_actor: viewer, p_limit: limit, p_only_mine: onlyMine });
  if (error) throw failed(error.message);
  return ((data ?? []) as ListRow[]).map((r) => ({ ...r, photos: r.photos.map((p) => publicUrl(sb, p)) }));
}

/** 이미 올린 내 글에 사진 더 붙이기(0010). 내 글이 아니면 not_found. 붙은 뒤 사진 수를 돌려준다. */
export async function attachMyRoutePhotos(author: string, routeId: string, photos: string[]): Promise<number> {
  const { data, error } = await client().rpc("attach_route_photos", {
    p_actor: author,
    p_route: routeId,
    p_photos: photos,
  });
  if (error) throw failed(error.message);
  return data as number;
}

/** 내 글 내리기 — 파일 먼저 지우고 글을 지운다(사진 줄은 cascade). 내 글이 아니면 false. */
export async function deleteMySharedRoute(author: string, routeId: string): Promise<boolean> {
  const sb = client();
  const { data: route, error } = await sb
    .from("shared_routes")
    .select("id")
    .eq("id", routeId)
    .eq("author_guest_id", author)
    .maybeSingle();
  if (error) throw failed(error.message);
  if (!route) return false;
  const { data: photos, error: pErr } = await sb.from("community_photos").select("path").eq("route_id", routeId);
  if (pErr) throw failed(pErr.message);
  const paths = ((photos ?? []) as { path: string }[]).map((p) => p.path);
  if (paths.length > 0) {
    const { error: rmErr } = await sb.storage.from(PHOTO_BUCKET).remove(paths);
    if (rmErr) throw failed(rmErr.message);
  }
  const { error: delErr } = await sb.from("shared_routes").delete().eq("id", routeId).eq("author_guest_id", author);
  if (delErr) throw failed(delErr.message);
  return true;
}
