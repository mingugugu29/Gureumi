// [추천엔진] Google Places Nearby Search (New) 호출/정규화. (Step 3)
// FieldMask 최소화(AC-16). 서버 전용(키 노출 금지) — fetch 주입 가능(테스트 용이).
import type { Category, CourseCategory, LatLng, Place } from "@/types";
import { fetchWithTimeout, GOOGLE_FETCH_TIMEOUT_MS } from "@/lib/httpTimeout";
import { CATEGORY_GOOGLE_TYPES } from "./category";
import { priceLevelToNumber, type RawPlace } from "./details";

const NEARBY_URL = "https://places.googleapis.com/v1/places:searchNearby";

/** Nearby 요청 FieldMask — 랭킹/무드/표시에 필요한 최소 필드만. */
export const NEARBY_FIELD_MASK = [
  "places.id",
  "places.location",
  "places.types",
  "places.primaryType",
  "places.displayName",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.currentOpeningHours.weekdayDescriptions",
  "places.googleMapsUri",
  "places.photos",
].join(",");

export interface NearbyQuery {
  center: LatLng;
  radiusM: number;
  /** Nearby 는 추천 3종만 찾는다 — `other` 는 직접 검색 전용이라 여기 올 수 없다. */
  category: CourseCategory;
  maxResults?: number;
}

export interface SearchNearbyDeps {
  apiKey: string;
  fetchImpl?: typeof fetch;
}

/** RawPlace → Place(우리 카테고리 부여). 순수 함수(테스트 대상). */
export function normalizeNearbyPlace(raw: RawPlace, category: Category): Place {
  return {
    placeId: raw.id,
    category,
    location: {
      lat: raw.location?.latitude ?? 0,
      lng: raw.location?.longitude ?? 0,
    },
    types: raw.types,
    primaryType: raw.primaryType,
    name: raw.displayName?.text,
    rating: raw.rating,
    userRatingCount: raw.userRatingCount,
    priceLevel: priceLevelToNumber(raw.priceLevel),
    openingHours: raw.currentOpeningHours?.weekdayDescriptions,
    googleMapsUri: raw.googleMapsUri,
    photoName: raw.photos?.[0]?.name,
  };
}

/** Nearby Search 요청 본문(순수 함수). */
export function buildNearbyBody(q: NearbyQuery) {
  return {
    includedTypes: CATEGORY_GOOGLE_TYPES[q.category],
    maxResultCount: q.maxResults ?? 20,
    locationRestriction: {
      circle: {
        center: { latitude: q.center.lat, longitude: q.center.lng },
        radius: q.radiusM,
      },
    },
    languageCode: "ko",
    regionCode: "KR",
  };
}

/** 좌표+반경 내 카테고리별 후보 검색 후 Place[] 정규화. place_id 저장은 호출부 책임. */
export async function searchNearby(
  q: NearbyQuery,
  deps: SearchNearbyDeps,
): Promise<Place[]> {
  const f = deps.fetchImpl ?? fetch;
  const res = await fetchWithTimeout(
    f,
    NEARBY_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": deps.apiKey,
        "X-Goog-FieldMask": NEARBY_FIELD_MASK,
      },
      body: JSON.stringify(buildNearbyBody(q)),
    },
    GOOGLE_FETCH_TIMEOUT_MS,
    "Nearby Search",
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Nearby Search 호출 실패 (${res.status}): ${text}`);
  }
  const data = (await res.json()) as { places?: RawPlace[] };
  return (data.places ?? []).map((p) => normalizeNearbyPlace(p, q.category));
}
