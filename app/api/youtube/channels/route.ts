// [유튜버 맛집] 유튜버(채널) 이름 검색. YouTube 검색은 1번에 100 단위라 IP 당 촘촘히 막고, 결과는 24시간 기억한다.
import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { searchChannels, youtubeErrorResponse } from "@/lib/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT = { limit: 15, windowMs: 60 * 60_000 };

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 1 || q.length > 60) {
    return NextResponse.json({ error: "유튜버 이름을 1~60자로 입력해 주세요" }, { status: 400 });
  }
  const limited = rateLimit(`yt-ch:${clientIp(req)}`, LIMIT);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "유튜버 검색을 너무 자주 했어요. 잠시 후 다시 시도해 주세요" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }
  try {
    return NextResponse.json({ channels: await searchChannels(q) });
  } catch (error) {
    return youtubeErrorResponse(error);
  }
}
