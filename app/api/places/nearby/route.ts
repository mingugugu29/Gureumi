// [추천엔진] Nearby Search 프록시. (Step 3)
// 좌표+반경 → 카테고리별 후보 검색, place_id 만 영구 upsert, 표시용은 응답으로 전달.
// Google 서버 키는 이 서버 라우트에서만 사용(클라이언트 노출 금지).
import { NextResponse } from "next/server";
import { z } from "zod";
import { searchNearbyCached } from "@/lib/nearbyCache";
import { COURSE_CATEGORY_ORDER } from "@/modules/recommendation/category";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import type { CourseCategory, Place } from "@/types";
import { placesApiKey } from "@/modules/settings/keyStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Google Nearby 직접 호출 프록시 — 남용/비용 통제(분당 상한).
const RATE_LIMIT = { limit: 30, windowMs: 60_000 };

const bodySchema = z.object({
  center: z.object({ lat: z.number(), lng: z.number() }),
  radiusM: z.number().int().positive().max(50_000),
  categories: z
    .array(z.enum(["restaurant", "cafe", "activity"]))
    .nonempty()
    .optional(),
  maxResults: z.number().int().positive().max(20).optional(),
});

export async function POST(req: Request) {
  const rl = rateLimit(clientIp(req), RATE_LIMIT);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 JSON 본문" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "요청 형식 오류", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { center, radiusM, categories, maxResults } = parsed.data;
  const cats: CourseCategory[] = categories ?? COURSE_CATEGORY_ORDER;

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
    const entries = await Promise.all(
      cats.map(async (category) => {
        const places = await searchNearbyCached(
          { center, radiusM, category, maxResults },
          { apiKey },
        );
        return [category, places] as const;
      }),
    );
    const placesByCategory = Object.fromEntries(entries) as Record<
      CourseCategory,
      Place[]
    >;
    return NextResponse.json({ places: placesByCategory });
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
