// 장소 영구식별자 저장 + 표시용 단기 캐시. (Step 3)
// 정책(AC-15): places 테이블엔 place_id/category/geom만 영구 저장.
//              표시용 Google 콘텐츠는 places_cache 에 TTL ≤ 30일로만 보관.
import { serverEnv } from "./env";
import { serverClient } from "./supabase";
import type { PlaceDetailsPayload } from "@/modules/recommendation/details";
import type { Place } from "@/types";

/**
 * place_id(+ category, 좌표)만 영구 upsert.
 * geom 은 PostGIS EWKT 문자열로 캐스팅(SRID=4326;POINT(lng lat)).
 */
export async function upsertPlaces(places: Place[]): Promise<void> {
  if (places.length === 0) return;
  const sb = serverClient();
  const rows = places.map((p) => ({
    place_id: p.placeId,
    category: p.category,
    geom: `SRID=4326;POINT(${p.location.lng} ${p.location.lat})`,
  }));
  const { error } = await sb
    .from("places")
    .upsert(rows, { onConflict: "place_id" });
  if (error) throw new Error(`places upsert 실패: ${error.message}`);
}

/** 만료되지 않은 캐시 payload 조회. 없거나 만료면 null. */
export async function getCachedDetails(
  placeId: string,
): Promise<PlaceDetailsPayload | null> {
  const sb = serverClient();
  const { data, error } = await sb
    .from("places_cache")
    .select("payload, expires_at")
    .eq("place_id", placeId)
    .maybeSingle();
  if (error) throw new Error(`places_cache 조회 실패: ${error.message}`);
  if (!data) return null;
  if (new Date(data.expires_at).getTime() <= Date.now()) return null;
  return data.payload as PlaceDetailsPayload;
}

/** 표시용 상세를 TTL과 함께 캐시 저장(upsert). */
export async function setCachedDetails(
  placeId: string,
  payload: PlaceDetailsPayload,
): Promise<void> {
  const sb = serverClient();
  const ttlDays = serverEnv().PLACES_CACHE_TTL_DAYS;
  const now = new Date();
  const expires = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);
  const { error } = await sb.from("places_cache").upsert(
    {
      place_id: placeId,
      payload,
      fetched_at: now.toISOString(),
      expires_at: expires.toISOString(),
    },
    { onConflict: "place_id" },
  );
  if (error) throw new Error(`places_cache 저장 실패: ${error.message}`);
}
