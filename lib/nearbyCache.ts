// Nearby Search 결과 캐시(비용 절감). 같은 지역·반경·카테고리의 반복 추천 시 Google 재호출을 건너뛴다.
// Nearby SKU 는 무료한도 5,000/월 + $32/1,000 로 이 앱 최대 비용원 → 캐시 히트가 곧 비용 절감.
// 정책(AC-15): 결과엔 Google 콘텐츠가 있으므로 TTL ≤ 30일. place_id 영구저장은 miss 시 upsertPlaces.
import { serverEnv } from "./env";
import { serverClient } from "./supabase";
import { upsertPlaces } from "./placesCache";
import { logEvent } from "./analytics";
import {
  searchNearby,
  type NearbyQuery,
  type SearchNearbyDeps,
} from "@/modules/recommendation/nearby";
import type { Category, LatLng, Place } from "@/types";

/**
 * 공간 버킷 캐시 키. 근접 좌표(≈100m 격자)+반경(100m 버킷)+카테고리가 같으면 동일 키를 공유한다.
 * 소수 3자리 ≈ 위도 111m / 경도 89m(서울 위도). 밀집 도심의 재추천에서 캐시 히트를 노린다.
 * (순수 함수 — 단위 테스트 대상.)
 */
export function nearbyCacheKey(
  center: LatLng,
  radiusM: number,
  category: Category,
): string {
  const lat = center.lat.toFixed(3);
  const lng = center.lng.toFixed(3);
  const r = Math.round(radiusM / 100) * 100; // 100m 버킷
  return `${category}:${lat}:${lng}:${r}`;
}

/** 만료되지 않은 캐시된 Nearby 결과. 없거나 만료면 null. */
export async function getCachedNearby(key: string): Promise<Place[] | null> {
  const sb = serverClient();
  const { data, error } = await sb
    .from("nearby_cache")
    .select("payload, expires_at")
    .eq("cache_key", key)
    .maybeSingle();
  if (error) throw new Error(`nearby_cache 조회 실패: ${error.message}`);
  if (!data) return null;
  if (new Date(data.expires_at).getTime() <= Date.now()) return null;
  return data.payload as Place[];
}

/** Nearby 결과를 TTL과 함께 캐시 저장(upsert). */
export async function setCachedNearby(
  key: string,
  places: Place[],
): Promise<void> {
  const sb = serverClient();
  const ttlDays = serverEnv().NEARBY_CACHE_TTL_DAYS;
  const now = new Date();
  const expires = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);
  const { error } = await sb.from("nearby_cache").upsert(
    {
      cache_key: key,
      payload: places,
      fetched_at: now.toISOString(),
      expires_at: expires.toISOString(),
    },
    { onConflict: "cache_key" },
  );
  if (error) throw new Error(`nearby_cache 저장 실패: ${error.message}`);
}

/**
 * 캐시 경유 Nearby 검색.
 *   hit  → Google 호출 0회(비용 0).
 *   miss → Google 호출 1회 + place_id 영구 upsert + 결과 캐시 저장.
 * 캐시 읽기/쓰기 실패는 비치명적 — Google 직접 호출로 폴백(서비스 흐름을 막지 않음).
 */
export async function searchNearbyCached(
  q: NearbyQuery,
  deps: SearchNearbyDeps,
): Promise<Place[]> {
  const key = nearbyCacheKey(q.center, q.radiusM, q.category);

  try {
    const cached = await getCachedNearby(key);
    if (cached) {
      // KPI: 캐시 히트(Google 호출 0회 = Nearby 비용 절감). 계측 실패는 비치명적.
      await logEvent("nearby_cache", undefined, {
        hit: true,
        category: q.category,
      });
      return cached;
    }
  } catch (err) {
    console.error("nearby_cache 조회 경고:", err);
  }

  const places = await searchNearby(q, deps);
  await upsertPlaces(places); // place_id 영구저장(course_slots FK 보장)
  try {
    await setCachedNearby(key, places);
  } catch (err) {
    console.error("nearby_cache 저장 경고:", err);
  }
  // KPI: 캐시 미스(Google Nearby 실제 호출).
  await logEvent("nearby_cache", undefined, {
    hit: false,
    category: q.category,
  });
  return places;
}
