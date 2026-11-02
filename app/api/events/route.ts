// KPI 이벤트 수집 엔드포인트(클라이언트 발생 이벤트용: slot_swapped, course_shared 등). (Step 6)
import { NextResponse } from "next/server";
import { z } from "zod";
import { logEvent } from "@/lib/analytics";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 클라이언트 발생 이벤트 — 남용/KPI 오염 통제(분당 상한).
const RATE_LIMIT = { limit: 60, windowMs: 60_000 };

const bodySchema = z.object({
  name: z.enum([
    "course_generated",
    "course_saved",
    "course_shared",
    "slot_swapped",
    "feedback",
  ]),
  courseId: z.string().uuid().optional(),
  props: z.record(z.string(), z.unknown()).optional(),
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
  const { name, courseId, props } = parsed.data;
  await logEvent(name, courseId, props);
  return NextResponse.json({ ok: true });
}
