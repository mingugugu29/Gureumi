// [피드백] "맞음/아니에요" 기록 + KPI 계측. (Step 6, AC-13)
import { NextResponse } from "next/server";
import { z } from "zod";
import { serverClient } from "@/lib/supabase";
import { logEvent } from "@/lib/analytics";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 피드백 남용/오염 통제(분당 상한).
const RATE_LIMIT = { limit: 60, windowMs: 60_000 };

const bodySchema = z.object({
  placeId: z.string().min(1),
  courseId: z.string().uuid().optional(),
  moodId: z.enum(["quiet", "aesthetic", "study", "nightview", "value"]).optional(),
  verdict: z.enum(["match", "mismatch"]),
});

export async function POST(req: Request) {
  const rl = rateLimit(clientIp(req), RATE_LIMIT);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "요청이 너무 많습니다." },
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
    return NextResponse.json({ error: "요청 형식 오류" }, { status: 400 });
  }
  const { placeId, courseId, moodId, verdict } = parsed.data;

  let sb;
  try {
    sb = serverClient();
  } catch {
    return NextResponse.json(
      { error: "서버에 Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 },
    );
  }

  try {
    const { error } = await sb.from("feedback").insert({
      place_id: placeId,
      course_id: courseId ?? null,
      mood_id: moodId ?? null,
      verdict,
    });
    if (error) throw new Error(error.message);

    await logEvent("feedback", courseId, { placeId, verdict, moodId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
