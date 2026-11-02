// [추천엔진] Place Photo (New) 미디어 프록시. (실사진 연동, AC-11)
// 클라이언트는 photoName만 전달 → 서버가 키로 Google 미디어를 받아 바이트로 반환(키 노출 방지).
// 비용/대역폭 통제: maxWidthPx 제한 + Cache-Control 로 브라우저/CDN 재호출 억제.
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildPhotoMediaUrl,
  clampPhotoWidth,
  isValidPhotoName,
} from "@/modules/recommendation/photo";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { fetchWithTimeout, GOOGLE_FETCH_TIMEOUT_MS } from "@/lib/httpTimeout";
import { placesApiKey } from "@/modules/settings/keyStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Google Photo media(과금 대상) 프록시 — 남용/비용 통제(분당 상한).
// 코스 1개=카드 3장 + swap. 브라우저 30일 캐시로 재호출은 억제되나 서버 상한도 둔다.
const RATE_LIMIT = { limit: 60, windowMs: 60_000 };

// 30일(places_cache TTL과 정합). immutable: 같은 photoName은 같은 이미지.
const CACHE_CONTROL = "public, max-age=2592000, s-maxage=2592000, immutable";

const querySchema = z.object({
  name: z.string().min(1).refine(isValidPhotoName, "유효하지 않은 photoName"),
  w: z.coerce.number().optional(),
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
    name: searchParams.get("name") ?? undefined,
    w: searchParams.get("w") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "유효한 name(사진) 파라미터가 필요합니다." },
      { status: 400 },
    );
  }
  const { name, w } = parsed.data;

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
    const url = buildPhotoMediaUrl(name, apiKey, clampPhotoWidth(w));
    // fetch는 기본적으로 리다이렉트를 따라가 실제 이미지 바이트를 받는다.
    const res = await fetchWithTimeout(
      fetch,
      url,
      {},
      GOOGLE_FETCH_TIMEOUT_MS,
      "Place Photo",
    );
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `사진 호출 실패 (${res.status}): ${text}` },
        { status: 502 },
      );
    }
    const contentType = res.headers.get("content-type") ?? "image/jpeg";
    const body = await res.arrayBuffer();
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": CACHE_CONTROL,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
