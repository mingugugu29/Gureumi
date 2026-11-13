// [유튜버 맛집] 찾은 가게를 기준 위치 근처만 남기고 가까운 순으로. 순수함수(단위 테스트 대상). (2026-11-13)
import type { Category, LatLng } from "@/types";
import { haversineM } from "@/modules/geo/distance";
import { categoryFromGoogleTypes } from "@/modules/trip/placeFromSearch";
import type { MergedCandidate } from "./extractPlaces";

/** 한 번에 장소 검색(유료)을 돌릴 최대 가게 수. 넘는 건 "더 있음"으로만 알린다. */
export const MAX_LOOKUPS = 25;
export const DEFAULT_RADIUS_KM = 20;
export const MAX_RADIUS_KM = 100;

/** 검색할 순서 — 주소가 있는 것 먼저(정확), 같은 가게가 여러 영상에 나왔으면 먼저. */
export function lookupOrder(candidates: readonly MergedCandidate[]): MergedCandidate[] {
  const score = (c: MergedCandidate) => (c.address ? 1000 : 0) + (c.name ? 100 : 0) + c.videoIds.length;
  return [...candidates].sort((a, b) => score(b) - score(a));
}

/** 공백·괄호·지점명 차이를 무시하고 이름이 같은 가게인가(이름만으로 찾은 결과를 믿을지 정할 때). */
export function sameStoreName(wanted: string, found: string): boolean {
  const norm = (s: string) => s.replace(/\s|\(.*?\)|본점|지점|[^\p{L}\p{N}]/gu, "").toLowerCase();
  const a = norm(wanted);
  const b = norm(found);
  if (a.length < 2 || b.length < 2) return false;
  return a.includes(b) || b.includes(a);
}

export interface FoundLike {
  placeId: string;
  name: string;
  location: LatLng;
  address: string;
  types: string[];
  primaryType?: string;
  googleMapsUri?: string;
}

export interface YoutubePlace {
  placeId: string;
  name: string;
  category: Category;
  lat: number;
  lng: number;
  address: string;
  distanceM: number;
  /** 주소 없이 이름으로만 찾았다 — 다른 지점일 수 있다. */
  approximate: boolean;
  videoIds: string[];
  googleMapsUri?: string;
  primaryType?: string;
}

/**
 * 후보 + 찾은 장소 → 반경 안의 가게, 가까운 순. 같은 장소(placeId)는 영상을 합친다.
 * 이름만으로 찾은 것은 찾은 이름이 원래 이름과 같을 때만 남긴다(엉뚱한 가게를 붙이지 않게).
 */
export function nearbyYoutubePlaces(
  entries: ReadonlyArray<{ candidate: MergedCandidate; found: FoundLike | null; approximate: boolean }>,
  base: LatLng,
  radiusKm: number,
): YoutubePlace[] {
  const radiusM = Math.min(Math.max(radiusKm, 1), MAX_RADIUS_KM) * 1000;
  const byId = new Map<string, YoutubePlace>();
  for (const { candidate, found, approximate } of entries) {
    if (!found) continue;
    if (approximate && !(candidate.name && sameStoreName(candidate.name, found.name))) continue;
    const distanceM = Math.round(haversineM(base, found.location));
    if (distanceM > radiusM) continue;
    const hit = byId.get(found.placeId);
    if (hit) {
      for (const v of candidate.videoIds) if (!hit.videoIds.includes(v)) hit.videoIds.push(v);
      hit.approximate = hit.approximate && approximate;
      continue;
    }
    byId.set(found.placeId, {
      placeId: found.placeId,
      name: found.name,
      category: categoryFromGoogleTypes(found.types, found.primaryType),
      lat: found.location.lat,
      lng: found.location.lng,
      address: found.address,
      distanceM,
      approximate,
      videoIds: [...candidate.videoIds],
      ...(found.googleMapsUri ? { googleMapsUri: found.googleMapsUri } : {}),
      ...(found.primaryType ? { primaryType: found.primaryType } : {}),
    });
  }
  return [...byId.values()].sort((a, b) => a.distanceM - b.distanceM);
}
