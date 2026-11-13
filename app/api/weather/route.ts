// [날씨] 날씨 프록시 — Open-Meteo 를 바닥에 깔고 기상청으로 덮는다. (W1 → W3)
//
// 왜 두 군데를 쓰나
//   기상청 단기예보는 ① **활용신청 승인**이 있어야 열리고 ② **3일치**뿐이다.
//   그 둘 때문에 날씨가 "오너가 신청을 마쳐야 겨우 보이는 기능"이 돼 있었다.
//   그래서 키 없이 16일치를 주는 Open-Meteo 를 **기본**으로 두고,
//   기상청이 될 때만 그 3일을 **덮어쓴다**(국내 단기 정확도는 기상청이 낫다).
//
// 🔑 키 취급 원칙(오너 지시):
//    기상청 인증키는 **이 서버 라우트에서만** 읽고 브라우저로 내려보내지 않는다.
//    키가 없거나 기상청이 거부해도 **에러를 내지 않는다** — Open-Meteo 값으로 응답하고,
//    왜 기상청을 못 썼는지는 `kmaNote` 로만 덧붙인다(화면은 조용히 정상 동작).
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { fetchWithTimeout } from "@/lib/httpTimeout";
import { resolveKey } from "@/modules/settings/keyStore";
import { isInKoreaGrid, toKmaGrid } from "@/modules/weather/grid";
import {
  FORECAST_DAYS,
  latestBase,
  summarizeForecast,
  type VilageFcstItem,
} from "@/modules/weather/kma";
import {
  OPEN_METEO_DAYS,
  openMeteoRange,
  openMeteoUrl,
  summarizeOpenMeteo,
  type OpenMeteoDaily,
} from "@/modules/weather/openMeteo";
import { mergeDays } from "@/modules/weather/merge";
import type { DayWeather } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = { limit: 60, windowMs: 60_000 };
const KMA_ENDPOINT =
  "https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0/getVilageFcst";

/** 같은 격자·같은 발표시각이면 재호출하지 않는다(기상청 일일 호출 한도 보호). */
const CACHE_TTL_MS = 30 * 60 * 1000;
const kmaCache = new Map<string, { at: number; items: VilageFcstItem[] }>();

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  /** 조회할 날짜들 `YYYY-MM-DD`, 쉼표 구분. */
  dates: z
    .string()
    .min(10)
    .transform((s) => s.split(",").filter(Boolean))
    .pipe(z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(30)),
});

/** 아무 데서도 못 받았을 때의 빈 하루. 값을 지어내지 않는다. */
function emptyDays(dates: string[]): DayWeather[] {
  return dates.map((date) => ({
    date,
    available: false,
    condition: null,
    tempMin: null,
    tempMax: null,
    pop: null,
  }));
}

/** 바닥 예보. 키가 없으므로 언제나 시도할 수 있다. */
async function fetchOpenMeteo(
  lat: number,
  lng: number,
  dates: string[],
): Promise<{ days: DayWeather[]; note?: string }> {
  // 창 밖 날짜가 섞이면 요청 전체가 거절된다 — 먼저 잘라낸다(openMeteoRange 주석 참고).
  const range = openMeteoRange(dates);
  if (!range) {
    return {
      days: emptyDays(dates),
      note: `아직 예보가 나오지 않은 날짜입니다(예보는 ${OPEN_METEO_DAYS}일치).`,
    };
  }

  // 성공한 예보는 잠깐 기억한다 — 새로고침할 때마다 Open-Meteo 가 느리면 날씨 무대가 통째로 비었다(2026-11-13).
  const url = openMeteoUrl(lat, lng, range);
  const cached = OPEN_METEO_CACHE.get(url);
  if (cached && cached.until > Date.now()) return { days: summarizeOpenMeteo(cached.daily, dates) };

  // 한 번 느리거나 끊기면 **한 번 더** 묻는다. 두 번 다 안 되면 그때 "예보 없음"으로 둔다(지어내지 않는다).
  let lastNote = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchWithTimeout(fetch, url, {}, undefined, "Open-Meteo 예보");
      if (!res.ok) {
        lastNote = `Open-Meteo 응답 오류 (${res.status})`;
        if (res.status < 500) break; // 요청이 틀린 건 다시 물어도 같다
        continue;
      }
      const json = (await res.json()) as { daily?: OpenMeteoDaily };
      if (json.daily) {
        if (OPEN_METEO_CACHE.size > 200) OPEN_METEO_CACHE.clear();
        OPEN_METEO_CACHE.set(url, { daily: json.daily, until: Date.now() + OPEN_METEO_CACHE_MS });
      }
      return { days: summarizeOpenMeteo(json.daily, dates) };
    } catch (err) {
      lastNote = (err as Error).message;
    }
  }
  return { days: emptyDays(dates), note: lastNote };
}

/** 같은 위치·기간 예보를 다시 묻지 않는 시간. 예보는 몇 시간 단위로 바뀌므로 30분이면 충분히 새롭다. */
const OPEN_METEO_CACHE_MS = 30 * 60_000;
const OPEN_METEO_CACHE: Map<string, { daily: OpenMeteoDaily; until: number }> = ((
  globalThis as unknown as { __openMeteoCache?: Map<string, { daily: OpenMeteoDaily; until: number }> }
).__openMeteoCache ??= new Map());

/**
 * 덮어쓰기용 기상청 예보.
 * **실패를 오류로 올리지 않는다** — 왜 못 썼는지 한 줄만 돌려주고 호출부가 무시한다.
 */
async function fetchKma(
  lat: number,
  lng: number,
  dates: string[],
): Promise<{ days: DayWeather[]; note?: string; baseDate?: string; baseTime?: string }> {
  const authKey = resolveKey("KMA_AUTH_KEY");
  if (!authKey) {
    return { days: [], note: "기상청 인증키가 없어 Open-Meteo 예보를 씁니다." };
  }

  const grid = toKmaGrid(lat, lng);
  if (!isInKoreaGrid(grid)) {
    return { days: [], note: "국내 지역이 아니라 기상청 예보는 건너뜁니다." };
  }

  const { baseDate, baseTime } = latestBase(new Date());
  const cacheKey = `${grid.nx}:${grid.ny}:${baseDate}:${baseTime}`;

  const hit = kmaCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { days: summarizeForecast(hit.items, dates), baseDate, baseTime };
  }

  const params = new URLSearchParams({
    authKey,
    pageNo: "1",
    numOfRows: "1000", // 3일 × 시간별 × 카테고리를 한 번에
    dataType: "JSON",
    base_date: baseDate,
    base_time: baseTime,
    nx: String(grid.nx),
    ny: String(grid.ny),
  });

  try {
    const res = await fetchWithTimeout(
      fetch,
      `${KMA_ENDPOINT}?${params.toString()}`,
      {},
      undefined,
      "기상청 단기예보",
    );

    if (!res.ok) {
      // 403은 "키가 틀렸다"가 아니라 "그 API를 활용신청 안 했다"인 경우가 많다.
      const body = await res.text();
      return {
        days: [],
        note: body.includes("활용신청")
          ? "기상청 '단기예보 조회' 활용신청이 아직 승인되지 않아 Open-Meteo 예보를 씁니다."
          : `기상청 응답 오류 (${res.status}) — Open-Meteo 예보를 씁니다.`,
      };
    }

    const json = (await res.json()) as {
      response?: {
        header?: { resultCode?: string; resultMsg?: string };
        body?: { items?: { item?: VilageFcstItem[] } };
      };
    };

    const code = json.response?.header?.resultCode;
    if (code && code !== "00") {
      return {
        days: [],
        note: `기상청 오류: ${json.response?.header?.resultMsg ?? code} — Open-Meteo 예보를 씁니다.`,
      };
    }

    const items = json.response?.body?.items?.item ?? [];
    kmaCache.set(cacheKey, { at: Date.now(), items });
    return { days: summarizeForecast(items, dates), baseDate, baseTime };
  } catch (err) {
    return { days: [], note: `${(err as Error).message} — Open-Meteo 예보를 씁니다.` };
  }
}

export async function GET(req: Request) {
  const rl = rateLimit(clientIp(req), RATE_LIMIT);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const url = new URL(req.url);
  const parsed = querySchema.safeParse({
    lat: url.searchParams.get("lat"),
    lng: url.searchParams.get("lng"),
    dates: url.searchParams.get("dates"),
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "요청 형식 오류", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { lat, lng, dates } = parsed.data;

  // 둘을 **동시에** 부른다. 기상청이 느리거나 막혀도 전체가 그만큼 느려지지 않는다.
  const [base, top] = await Promise.all([
    fetchOpenMeteo(lat, lng, dates),
    fetchKma(lat, lng, dates),
  ]);

  const days = mergeDays(base.days, top.days);
  const usedKma = days.some((d) => d.source === "kma");

  return NextResponse.json({
    days,
    /** 어느 출처가 실제로 쓰였는지 — 화면에 "기상청/Open-Meteo"를 표시할 때 쓴다. */
    sources: {
      base: "open-meteo",
      overlay: usedKma ? "kma" : null,
    },
    forecastDays: { kma: FORECAST_DAYS, openMeteo: OPEN_METEO_DAYS },
    ...(top.baseDate ? { baseDate: top.baseDate, baseTime: top.baseTime } : {}),
    ...(top.note ? { kmaNote: top.note } : {}),
    ...(base.note ? { openMeteoNote: base.note } : {}),
  });
}
