// [코스구성] 코스 생성 오케스트레이션. (Step 5)
// nearby(카테고리별) → 무드 스코어 → 랭킹 → compose. candidates도 반환해 클라이언트 swap이
// 추가 API 호출 없이 동작(§8 비용통제).
import { NextResponse } from "next/server";
import { z } from "zod";
import { searchNearbyCached } from "@/lib/nearbyCache";
import { COURSE_CATEGORY_ORDER } from "@/modules/recommendation/category";
import { rankCandidates, type RankInput } from "@/modules/recommendation/ranking";
import { composeCourse } from "@/modules/course/compose";
import { haversineM } from "@/modules/course/route";
import { aggregateMoodScore, moodPenalty, scorePlace } from "@/modules/mood/score";
import { loadMoodRules } from "@/modules/mood/rules";
import { logEvent } from "@/lib/analytics";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import type { Category, ScoredPlace } from "@/types";
import { placesApiKey } from "@/modules/settings/keyStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 추천 1회 = Google Nearby 3회. 남용/비용 통제(분당 상한).
const RATE_LIMIT = { limit: 20, windowMs: 60_000 };

const bodySchema = z.object({
  center: z.object({ lat: z.number(), lng: z.number() }),
  radiusM: z.number().int().positive().max(50_000),
  moodIds: z
    .array(z.enum(["quiet", "aesthetic", "study", "nightview", "value"]))
    .nonempty(),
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
  const { center, radiusM, moodIds } = parsed.data;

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
    const rules = await loadMoodRules();

    const entries = await Promise.all(
      COURSE_CATEGORY_ORDER.map(async (category) => {
        const places = await searchNearbyCached(
          { center, radiusM, category },
          { apiKey },
        );
        const rankInputs: RankInput[] = places.map((place) => ({
          place,
          moodScore: aggregateMoodScore(scorePlace(place, moodIds, rules)),
          moodPenalty: moodPenalty(place, moodIds, rules),
          distanceM: haversineM(center, place.location),
        }));
        return [category, rankCandidates(rankInputs)] as const;
      }),
    );

    const rankedByCategory = Object.fromEntries(entries) as Record<
      Category,
      ScoredPlace[]
    >;

    const { course, emptyCategories } = composeCourse({
      anchor: center,
      radiusM,
      moodIds,
      rankedByCategory,
    });

    await logEvent("course_generated", undefined, {
      moodIds,
      radiusM,
      emptyCategories,
    });

    return NextResponse.json({
      course,
      emptyCategories,
      candidatesByCategory: rankedByCategory,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
