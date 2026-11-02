// [추천엔진] Google Place Details (New) 호출/정규화 + 캐시 payload 타입. (Step 3)
// FieldMask 최소화(AC-16). 서버 전용(키 노출 금지) — fetch 주입 가능(테스트 용이).
import { fetchWithTimeout, GOOGLE_FETCH_TIMEOUT_MS } from "@/lib/httpTimeout";

const DETAILS_BASE_URL = "https://places.googleapis.com/v1/places/";

/** Details 요청 FieldMask — 표시에 필요한 최소 필드만. */
export const DETAILS_FIELD_MASK = [
  "id",
  "location",
  "displayName",
  "rating",
  "userRatingCount",
  "priceLevel",
  "currentOpeningHours.weekdayDescriptions",
  "googleMapsUri",
  "photos",
].join(",");

/** places_cache 에 저장하는 표시용 payload(영구 저장 아님 — TTL ≤ 30일). */
export interface PlaceDetailsPayload {
  placeId: string;
  location?: { lat: number; lng: number };
  name?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: number;
  openingHours?: string[];
  googleMapsUri?: string;
  /** 사진 미디어 resource name. 실제 이미지 URL은 별도 프록시에서 생성(키 보호). */
  photoName?: string;
}

/** Places API New 의 priceLevel enum → 0~4 숫자. */
export function priceLevelToNumber(level?: string): number | undefined {
  switch (level) {
    case "PRICE_LEVEL_FREE":
      return 0;
    case "PRICE_LEVEL_INEXPENSIVE":
      return 1;
    case "PRICE_LEVEL_MODERATE":
      return 2;
    case "PRICE_LEVEL_EXPENSIVE":
      return 3;
    case "PRICE_LEVEL_VERY_EXPENSIVE":
      return 4;
    default:
      return undefined;
  }
}

/** Places API New 의 단일 place 응답(부분). FieldMask로 요청한 필드만 존재. */
export interface RawPlace {
  id: string;
  displayName?: { text?: string };
  location?: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  currentOpeningHours?: { weekdayDescriptions?: string[] };
  googleMapsUri?: string;
  photos?: { name?: string }[];
  types?: string[];
  primaryType?: string;
}

/** RawPlace → 캐시 payload(순수 함수, 테스트 대상). */
export function normalizeDetails(raw: RawPlace): PlaceDetailsPayload {
  return {
    placeId: raw.id,
    location: raw.location
      ? { lat: raw.location.latitude, lng: raw.location.longitude }
      : undefined,
    name: raw.displayName?.text,
    rating: raw.rating,
    userRatingCount: raw.userRatingCount,
    priceLevel: priceLevelToNumber(raw.priceLevel),
    openingHours: raw.currentOpeningHours?.weekdayDescriptions,
    googleMapsUri: raw.googleMapsUri,
    photoName: raw.photos?.[0]?.name,
  };
}

export interface FetchDetailsDeps {
  apiKey: string;
  fetchImpl?: typeof fetch;
}

/** place_id 로 상세 조회 후 payload 로 정규화. */
export async function fetchPlaceDetails(
  placeId: string,
  deps: FetchDetailsDeps,
): Promise<PlaceDetailsPayload> {
  const f = deps.fetchImpl ?? fetch;
  const res = await fetchWithTimeout(
    f,
    `${DETAILS_BASE_URL}${encodeURIComponent(placeId)}`,
    {
      method: "GET",
      headers: {
        "X-Goog-Api-Key": deps.apiKey,
        "X-Goog-FieldMask": DETAILS_FIELD_MASK,
      },
    },
    GOOGLE_FETCH_TIMEOUT_MS,
    "Place Details",
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Place Details 호출 실패 (${res.status}): ${text}`);
  }
  const raw = (await res.json()) as RawPlace;
  return normalizeDetails(raw);
}
