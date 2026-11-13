// [유튜버 맛집] YouTube Data API + Google 장소 찾기 — **서버 전용**. (2026-11-13)
//
// ⚠️ 키(YOUTUBE_API_KEY, GOOGLE_PLACES_API_KEY)는 서버에서만 쓴다. 응답·로그에 키를 싣지 않는다.
//
// 💰 한도·비용을 아끼는 규칙
//   · YouTube 무료 한도 하루 10,000 단위. 채널 검색 1번 = 100, 영상 목록 50개 = 1.
//     → 채널 검색은 24시간, 채널 영상 목록은 6시간 메모리에 기억한다(같은 사람을 또 찾으면 0).
//   · 장소 찾기(Places Text Search)는 유료다 → 같은 문장은 기억하고, 한 번에 찾는 가게 수에 상한을 둔다.
//   · YouTube 정책: API 로 받은 자료는 길어야 30일만 보관할 수 있다 — 메모리 캐시는 그보다 훨씬 짧다.
import { NextResponse } from "next/server";
import { fetchWithTimeout } from "./httpTimeout";
import { resolveKey } from "@/modules/settings/keyStore";
import type { LatLng } from "@/types";
import type { VideoText } from "@/modules/youtube/extractPlaces";

export class YoutubeError extends Error {
  constructor(
    readonly code: "no_key" | "no_places_key" | "quota" | "not_found" | "failed",
    message: string,
  ) {
    super(message);
  }
}

const YT = "https://www.googleapis.com/youtube/v3";

// ── 메모리 캐시 ───────────────────────────────────────────────────

interface Entry<T> {
  value: T;
  until: number;
}
const BAG = globalThis as unknown as { __ytCache?: Map<string, Entry<unknown>> };
const cache: Map<string, Entry<unknown>> = (BAG.__ytCache ??= new Map());
const MAX_ENTRIES = 500;

async function remember<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key) as Entry<T> | undefined;
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await load();
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
  cache.set(key, { value, until: Date.now() + ms });
  return value;
}

// ── YouTube ───────────────────────────────────────────────────────

function youtubeKey(): string {
  const key = resolveKey("YOUTUBE_API_KEY");
  if (!key) throw new YoutubeError("no_key", "YouTube API 키가 아직 설정되지 않았어요.");
  return key;
}

async function ytGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams({ ...params, key: youtubeKey() });
  const res = await fetchWithTimeout(fetch, `${YT}/${path}?${qs.toString()}`, {}, 10_000, "YouTube Data API");
  if (res.ok) return (await res.json()) as T;
  let reason = "";
  try {
    reason = ((await res.json()) as { error?: { errors?: Array<{ reason?: string }> } }).error?.errors?.[0]?.reason ?? "";
  } catch {
    // 본문이 JSON 이 아닐 수 있다
  }
  if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") {
    throw new YoutubeError("quota", "오늘 쓸 수 있는 YouTube 검색 한도를 다 썼어요. 내일 다시 시도해 주세요.");
  }
  if (reason === "accessNotConfigured") {
    throw new YoutubeError("no_key", "YouTube Data API v3 가 이 키의 프로젝트에서 꺼져 있어요.");
  }
  throw new YoutubeError("failed", `YouTube 응답 오류 (${res.status}${reason ? ` ${reason}` : ""})`);
}

export interface ChannelHit {
  channelId: string;
  title: string;
  thumbnail: string | null;
  description: string;
}

/** 채널 이름으로 찾기(100 단위). 24시간 기억. */
export async function searchChannels(q: string): Promise<ChannelHit[]> {
  const query = q.trim().slice(0, 60);
  return remember(`ch:${query.toLowerCase()}`, 24 * 3_600_000, async () => {
    const json = await ytGet<{
      items?: Array<{ id?: { channelId?: string }; snippet?: { title?: string; description?: string; thumbnails?: { default?: { url?: string } } } }>;
    }>("search", { part: "snippet", type: "channel", q: query, maxResults: "8", regionCode: "KR", relevanceLanguage: "ko" });
    return (json.items ?? [])
      .filter((i) => i.id?.channelId)
      .map((i) => ({
        channelId: i.id!.channelId!,
        title: i.snippet?.title ?? "",
        thumbnail: i.snippet?.thumbnails?.default?.url ?? null,
        description: (i.snippet?.description ?? "").slice(0, 120),
      }));
  });
}

export interface ChannelVideos {
  title: string;
  videos: Array<VideoText & { publishedAt: string }>;
}

/** 채널의 최근 영상(최대 100개) 제목·설명. 1+2 단위. 6시간 기억. */
export async function channelVideos(channelId: string, max = 100): Promise<ChannelVideos> {
  if (!/^UC[0-9A-Za-z_-]{20,30}$/.test(channelId)) throw new YoutubeError("not_found", "채널을 찾을 수 없어요.");
  return remember(`vids:${channelId}:${max}`, 6 * 3_600_000, async () => {
    const ch = await ytGet<{ items?: Array<{ snippet?: { title?: string }; contentDetails?: { relatedPlaylists?: { uploads?: string } } }> }>(
      "channels",
      { part: "snippet,contentDetails", id: channelId },
    );
    const item = ch.items?.[0];
    const uploads = item?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploads) throw new YoutubeError("not_found", "채널을 찾을 수 없어요.");
    const videos: ChannelVideos["videos"] = [];
    let pageToken: string | undefined;
    do {
      const page = await ytGet<{
        nextPageToken?: string;
        items?: Array<{ snippet?: { title?: string; description?: string; publishedAt?: string; resourceId?: { videoId?: string } } }>;
      }>("playlistItems", { part: "snippet", playlistId: uploads, maxResults: "50", ...(pageToken ? { pageToken } : {}) });
      for (const it of page.items ?? []) {
        const id = it.snippet?.resourceId?.videoId;
        if (!id) continue;
        videos.push({ videoId: id, title: it.snippet?.title ?? "", description: it.snippet?.description ?? "", publishedAt: it.snippet?.publishedAt ?? "" });
      }
      pageToken = page.nextPageToken;
    } while (pageToken && videos.length < max);
    return { title: item?.snippet?.title ?? "", videos: videos.slice(0, max) };
  });
}

// ── 장소 찾기(Google Places Text Search) ──────────────────────────

export interface FoundPlace {
  placeId: string;
  name: string;
  location: LatLng;
  address: string;
  types: string[];
  primaryType?: string;
  googleMapsUri?: string;
}

const PLACES_TEXT = "https://places.googleapis.com/v1/places:searchText";
const TEXT_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.location",
  "places.formattedAddress",
  "places.types",
  "places.primaryType",
  "places.googleMapsUri",
].join(",");

/**
 * 문장 하나 → 가장 맞는 장소 하나. 못 찾으면 null. 같은 문장·같은 근처는 하루 기억한다.
 * 보관 기간: 이 프로젝트의 Google 장소 정보 규칙(places_cache ≤ 30일, 0001 마이그레이션)보다 훨씬 짧은
 *   **24시간 메모리**만 쓴다. 화면에는 Google 출처를 함께 표시한다(YoutuberPlaces).
 * near 가 있으면 그 주변을 먼저 본다(locationBias) — 이름만으로 찾을 때 필수다.
 */
export async function findPlace(query: string, near: LatLng | null): Promise<FoundPlace | null> {
  const key = resolveKey("GOOGLE_PLACES_API_KEY");
  if (!key) throw new YoutubeError("no_places_key", "장소 검색 키(GOOGLE_PLACES_API_KEY)가 없어 위치를 찾을 수 없어요.");
  const nearKey = near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : "-";
  return remember(`pl:${query}|${nearKey}`, 24 * 3_600_000, async () => {
    const body: Record<string, unknown> = { textQuery: query, languageCode: "ko", regionCode: "KR", maxResultCount: 1 };
    if (near) body.locationBias = { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 30_000 } };
    const res = await fetchWithTimeout(
      fetch,
      PLACES_TEXT,
      { method: "POST", headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": TEXT_FIELD_MASK }, body: JSON.stringify(body) },
      10_000,
      "Google 장소 검색",
    );
    if (!res.ok) throw new YoutubeError("failed", `장소 검색 오류 (${res.status})`);
    const json = (await res.json()) as {
      places?: Array<{ id: string; displayName?: { text?: string }; location?: { latitude: number; longitude: number }; formattedAddress?: string; types?: string[]; primaryType?: string; googleMapsUri?: string }>;
    };
    const p = json.places?.[0];
    if (!p?.location) return null;
    return {
      placeId: p.id,
      name: p.displayName?.text ?? query,
      location: { lat: p.location.latitude, lng: p.location.longitude },
      address: p.formattedAddress ?? "",
      types: p.types ?? [],
      ...(p.primaryType ? { primaryType: p.primaryType } : {}),
      ...(p.googleMapsUri ? { googleMapsUri: p.googleMapsUri } : {}),
    };
  });
}

/** 오류 → 사람 말 응답. 키·내부 메시지는 싣지 않는다(YoutubeError 의 문구는 우리가 쓴 것). */
export function youtubeErrorResponse(error: unknown) {
  if (error instanceof YoutubeError) {
    const status = error.code === "no_key" || error.code === "no_places_key" ? 503 : error.code === "quota" ? 429 : error.code === "not_found" ? 404 : 502;
    return NextResponse.json({ error: error.message, code: error.code }, { status });
  }
  console.error("[youtube]", error);
  return NextResponse.json({ error: "유튜버 정보를 불러오지 못했어요", code: "failed" }, { status: 500 });
}
