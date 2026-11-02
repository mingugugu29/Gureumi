// [추천엔진] Place Details 프록시(캐시 경유). (Step 3)
// 캐시 hit → 즉시 반환. miss → Google 호출 후 TTL 캐시 저장(상세 호출 억제, ToS 30일 룰).
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCachedDetails, setCachedDetails } from "@/lib/placesCache";
import { fetchPlaceDetails } from "@/modules/recommendation/details";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { placesApiKey } from "@/modules/settings/keyStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 캐시 미스 시 Google Details(과금)를 호출 — 남용/비용 통제(분당 상한).
const RATE_LIMIT = { limit: 60, windowMs: 60_000 };

const querySchema = z.object({
  placeId: z.string().min(1),
});

export async function GET(req: Request) {
  const rl = rateLimit(clientIp(req), RATE_LIMIT);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const { searchParams } = new URL(req.url);
  const parsed = querySchema.safeParse({
    placeId: searchParams.get("placeId") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "placeId 쿼리 파라미터가 필요합니다." },
      { status: 400 },
    );
  }

  const { placeId } = parsed.data;

  try {
    const cached = await getCachedDetails(placeId);
    if (cached) {
      return NextResponse.json({ details: cached, cached: true });
    }
  } catch (err) {
    // 캐시 조회 실패는 치명적이지 않음 → Google 직접 호출로 폴백
    console.error("places_cache 조회 경고:", err);
  }

  let apiKey: string;
  try {
    apiKey = placesApiKey();
  } catch {
    return NextResponse.json(
      { error: "서버에 GOOGLE_PLACES_API_KEY 가 설정되지 않았습니다." },
      { status: 503 },
    );
  }

  try {
    const details = await fetchPlaceDetails(placeId, { apiKey });
    try {
      await setCachedDetails(placeId, details);
    } catch (err) {
      console.error("places_cache 저장 경고:", err);
    }
    return NextResponse.json({ details, cached: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
