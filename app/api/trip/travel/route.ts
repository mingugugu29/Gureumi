// [여행루트] 이동시간 실측 프록시 — Routes API 를 Day당 1회만 부른다. (V6-a)
//
// 🔑 키 취급 원칙(오너 지시, /api/weather 와 같다):
//    경로 키는 **이 서버 라우트에서만** 읽고 브라우저로 내려보내지 않는다.
//    키가 없거나 Google 이 거부해도 **에러를 내지 않는다** — `available: false` 와
//    사람이 읽을 `note` 만 돌려주고, 화면은 직선거리 추정치를 그대로 쓴다.
//
// 💰 호출 수를 줄이는 장치 둘
//    ① 브라우저 쪽 훅이 Day 단위로 한 번만 부른다(`useTripTravel`).
//    ② 같은 (이동수단 + 지점들) 조합은 이 서버에서 캐시로 막는다. 일행 셋이 같은 Day를
//       열어도 Google 호출은 한 번이다.
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { fetchWithTimeout } from "@/lib/httpTimeout";
import { routesApiKey } from "@/modules/settings/keyStore";
import {
  buildComputeRoutesBody,
  COMPUTE_ROUTES_URL,
  MAX_ROUTE_POINTS,
  parseComputeRoutes,
  ROUTES_FIELD_MASK,
} from "@/modules/trip/routesApi";
import type { MeasuredLeg } from "@/modules/trip/travel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = { limit: 30, windowMs: 60_000 };

/** 같은 경로를 다시 묻지 않는 시간. 길이 하루 안에 바뀌는 값은 아니다. */
const CACHE_TTL_MS = 60 * 60 * 1000;
const routeCache = new Map<string, { at: number; legs: MeasuredLeg[] }>();

const bodySchema = z.object({
  mode: z.enum(["walk", "drive"]),
  /** 출발 → 경유 → 도착. 구간 순서 그대로. */
  points: z
    .array(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      }),
    )
    .min(2)
    .max(MAX_ROUTE_POINTS),
});

export interface TravelResponse {
  /** 실측값이 있는가. false면 화면은 추정치를 유지한다(오류가 아니다). */
  available: boolean;
  legs: MeasuredLeg[];
  /** 왜 실측을 못 썼는지 한 줄. 정상일 때는 없다. */
  note?: string;
}

/** 좌표는 소수 5자리(약 1m)까지만 캐시 키에 쓴다 — 지도 클릭 오차로 캐시가 새지 않게. */
function cacheKey(mode: string, points: { lat: number; lng: number }[]): string {
  return `${mode}|${points
    .map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`)
    .join(";")}`;
}

function unavailable(note: string): NextResponse {
  return NextResponse.json({ available: false, legs: [], note } satisfies TravelResponse);
}

export async function POST(req: Request) {
  const rl = rateLimit(clientIp(req), RATE_LIMIT);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON 형식 오류" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "요청 형식 오류", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { mode, points } = parsed.data;

  const key = routesApiKey();
  if (!key) {
    // 키 없음은 정상 상태다. 화면은 "직선거리 추정" 그대로 돌아간다.
    return unavailable("경로 서버 키가 없어 직선거리 추정치를 씁니다.");
  }

  const ck = cacheKey(mode, points);
  const hit = routeCache.get(ck);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return NextResponse.json({ available: true, legs: hit.legs } satisfies TravelResponse);
  }

  const body = buildComputeRoutesBody(points, mode);
  if (!body) return unavailable("지점이 너무 많아 실제 경로를 건너뜁니다.");

  let res: Response;
  try {
    res = await fetchWithTimeout(
      fetch,
      COMPUTE_ROUTES_URL,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": ROUTES_FIELD_MASK,
        },
        body: JSON.stringify(body),
      },
      undefined,
      "Routes computeRoutes",
    );
  } catch (err) {
    return unavailable(`${(err as Error).message} — 추정치를 씁니다.`);
  }

  if (!res.ok) {
    const text = await res.text();
    // 403 은 "키가 틀렸다"보다 "그 키에 Routes API 를 안 켰다"인 경우가 많다
    // (기상청 활용신청과 같은 함정). 둘을 구분해 적어 둔다.
    const note =
      res.status === 403
        ? "경로 키가 거부됐습니다 — Routes API 사용 설정/키 제한을 확인하세요. 지금은 추정치를 씁니다."
        : `Routes 응답 오류 (${res.status}) — 추정치를 씁니다. ${text.slice(0, 120)}`;
    return unavailable(note);
  }

  const result = parseComputeRoutes(await res.json(), points.length - 1);
  if (!result.ok) return unavailable(result.note);

  routeCache.set(ck, { at: Date.now(), legs: result.legs });
  return NextResponse.json({ available: true, legs: result.legs } satisfies TravelResponse);
}
