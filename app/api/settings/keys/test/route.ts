// [설정] 키 연결 테스트 — 실제 API를 한 번 호출해 본다. 개발 환경 전용. (S1)
//
// "저장은 됐는데 진짜 되는 건가?" 를 없애는 게 목적이다.
// 특히 기상청은 **키가 유효한 것** 과 **그 API를 활용신청한 것** 이 별개라서,
// 둘을 구분해 알려주지 않으면 원인을 못 찾는다(실제로 한 번 막혔던 지점).
import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchWithTimeout } from "@/lib/httpTimeout";
import { resolveKey } from "@/modules/settings/keyStore";
import { isSettingsEnabled } from "@/modules/settings/keyStore";
import { latestBase } from "@/modules/weather/kma";
import {
  buildComputeRoutesBody,
  COMPUTE_ROUTES_URL,
  ROUTES_FIELD_MASK,
} from "@/modules/trip/routesApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KMA_FCST =
  "https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0/getVilageFcst";
/** 키 자체가 살아있는지만 보는 가벼운 엔드포인트(활용신청 불필요). */
const KMA_PING = "https://apihub.kma.go.kr/api/typ01/url/gts_syn1.php";
const PLACES_SEARCH = "https://places.googleapis.com/v1/places:searchText";

const bodySchema = z.object({
  id: z.enum([
    "GOOGLE_PLACES_API_KEY",
    "GOOGLE_ROUTES_API_KEY",
    "KMA_AUTH_KEY",
    "YOUTUBE_API_KEY",
  ]),
  /** 저장 전에 입력칸의 값을 바로 시험할 때 쓴다. 없으면 저장된 값으로 시험. */
  value: z.string().max(500).optional(),
});

export interface TestResult {
  ok: boolean;
  /** 사람이 읽을 결론 한 줄. */
  message: string;
  /** 다음에 뭘 해야 하는지. 없으면 할 일 없음. */
  hint?: string;
}

/**
 * YouTube 키 확인 — videos.list(1 단위)로 공개 영상 하나를 묻는다. 검색(100 단위)은 쓰지 않는다.
 * 키 원문은 응답·로그에 담지 않는다.
 */
async function testYoutube(key: string): Promise<TestResult> {
  const qs = new URLSearchParams({ part: "id", id: "jNQXAC9IVRw", key });
  let res: Response;
  try {
    res = await fetchWithTimeout(fetch, `https://www.googleapis.com/youtube/v3/videos?${qs.toString()}`, {}, 10_000, "YouTube Data API");
  } catch (err) {
    return { ok: false, message: `호출 실패: ${(err as Error).message}` };
  }
  if (res.ok) return { ok: true, message: "YouTube 키가 동작해요." };
  let reason = "";
  try {
    const json = (await res.json()) as { error?: { errors?: Array<{ reason?: string }> } };
    reason = json.error?.errors?.[0]?.reason ?? "";
  } catch {
    // 본문이 JSON 이 아닐 수 있다
  }
  if (reason === "accessNotConfigured") {
    return { ok: false, message: "이 키의 프로젝트에서 YouTube Data API v3 가 꺼져 있어요.", hint: "Google Cloud 콘솔 → 라이브러리에서 YouTube Data API v3 를 '사용'으로 바꾸세요." };
  }
  if (reason === "quotaExceeded") {
    return { ok: false, message: "오늘 쓸 수 있는 YouTube 한도를 다 썼어요.", hint: "한국 시간 오후 4~5시쯤(태평양 자정) 다시 채워집니다." };
  }
  if (res.status === 400 || reason === "keyInvalid") {
    return { ok: false, message: "키가 올바르지 않아요.", hint: "복사할 때 앞뒤가 잘리지 않았는지 확인하세요." };
  }
  if (res.status === 403) {
    return { ok: false, message: `키가 거절됐어요 (${reason || 403}).`, hint: "API 제한·애플리케이션 제한(리퍼러 제한이면 서버에서 거부됩니다)을 확인하세요." };
  }
  return { ok: false, message: `YouTube 응답 오류 (${res.status})` };
}

async function testKma(key: string): Promise<TestResult> {
  const { baseDate, baseTime } = latestBase(new Date());
  const qs = new URLSearchParams({
    pageNo: "1",
    numOfRows: "1",
    dataType: "JSON",
    base_date: baseDate,
    base_time: baseTime,
    nx: "60",
    ny: "127", // 서울
    authKey: key,
  });

  let res: Response;
  try {
    res = await fetchWithTimeout(
      fetch,
      `${KMA_FCST}?${qs.toString()}`,
      {},
      10_000,
      "기상청 단기예보",
    );
  } catch (err) {
    return { ok: false, message: `호출 실패: ${(err as Error).message}` };
  }

  const text = await res.text();

  if (res.ok) {
    try {
      const json = JSON.parse(text) as {
        response?: { header?: { resultCode?: string; resultMsg?: string } };
      };
      const code = json.response?.header?.resultCode;
      if (code === "00") {
        return { ok: true, message: "정상 — 단기예보를 받아왔습니다." };
      }
      return {
        ok: false,
        message: `기상청 오류: ${json.response?.header?.resultMsg ?? code ?? "알 수 없음"}`,
      };
    } catch {
      return { ok: false, message: "응답을 해석할 수 없습니다." };
    }
  }

  // 403 등 — 키가 죽은 건지, 활용신청만 안 된 건지 갈라서 알려준다.
  const subscribeIssue = text.includes("활용신청");
  if (subscribeIssue) {
    const alive = await pingKma(key);
    return {
      ok: false,
      message: alive
        ? "키는 유효하지만 '단기예보 조회서비스'를 아직 활용신청하지 않았습니다."
        : "활용신청이 필요하며, 키 자체도 확인되지 않았습니다.",
      hint: "apihub.kma.go.kr 로그인 → 단기예보 조회서비스 → 활용신청(승인 후 재시도)",
    };
  }

  return {
    ok: false,
    message: `기상청 응답 오류 (HTTP ${res.status}) ${text.slice(0, 160)}`,
  };
}

/** 키가 살아있는지만 확인(활용신청과 무관한 엔드포인트). */
async function pingKma(key: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      fetch,
      `${KMA_PING}?tm=202211301200&dtm=3&stn=47&help=1&authKey=${encodeURIComponent(key)}`,
      {},
      10_000,
      "기상청 키 확인",
    );
    if (!res.ok) return false;
    const body = await res.text();
    // 인증 실패 시에도 200으로 안내문을 주는 경우가 있어 본문을 본다.
    return body.includes("#START7777");
  } catch {
    return false;
  }
}

async function testPlaces(key: string): Promise<TestResult> {
  let res: Response;
  try {
    res = await fetchWithTimeout(
      fetch,
      PLACES_SEARCH,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": "places.id",
        },
        body: JSON.stringify({
          textQuery: "서울특별시청",
          languageCode: "ko",
          maxResultCount: 1,
        }),
      },
      10_000,
      "Places Text Search",
    );
  } catch (err) {
    return { ok: false, message: `호출 실패: ${(err as Error).message}` };
  }

  if (res.ok) {
    return { ok: true, message: "정상 — Places API 호출에 성공했습니다." };
  }

  const text = await res.text();
  if (res.status === 403 && text.includes("referer")) {
    return {
      ok: false,
      message: "리퍼러 제한이 걸린 키입니다. 서버 호출에서는 거부됩니다.",
      hint: "브라우저 키 말고, 애플리케이션 제한이 '없음'(또는 IP)인 서버용 키를 따로 만들어 넣으세요.",
    };
  }
  if (res.status === 403) {
    return {
      ok: false,
      message: "거부됨 — Places API (New)가 사용 설정되지 않았을 수 있습니다.",
      hint: "Google Cloud 콘솔 → API 및 서비스 → 'Places API (New)' 사용 설정",
    };
  }
  return {
    ok: false,
    message: `Places 응답 오류 (HTTP ${res.status}) ${text.slice(0, 160)}`,
  };
}

/**
 * 경로 키 확인 — 서울시청에서 광화문까지 도보 경로를 한 번 물어본다. (V6-a)
 * 실제 호출과 **같은 FieldMask** 를 쓴다. 등급이 다른 필드로 시험하면
 * "테스트는 되는데 앱에서는 거부"가 생긴다.
 */
async function testRoutes(key: string): Promise<TestResult> {
  const body = buildComputeRoutesBody(
    [
      { lat: 37.5663, lng: 126.9779 }, // 서울시청
      { lat: 37.5759, lng: 126.9769 }, // 광화문
    ],
    "walk",
  );
  if (!body) return { ok: false, message: "요청을 만들 수 없습니다(내부 오류)." };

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
      10_000,
      "Routes computeRoutes",
    );
  } catch (err) {
    return { ok: false, message: `호출 실패: ${(err as Error).message}` };
  }

  if (res.ok) {
    return { ok: true, message: "정상 — 실제 경로를 받아왔습니다." };
  }

  const text = await res.text();
  if (res.status === 403 && text.includes("referer")) {
    return {
      ok: false,
      message: "리퍼러 제한이 걸린 키입니다. 서버 호출에서는 거부됩니다.",
      hint: "애플리케이션 제한이 '없음'(또는 IP)인 서버용 키를 쓰세요.",
    };
  }
  if (res.status === 403) {
    return {
      ok: false,
      message: "거부됨 — 이 키에 Routes API 가 켜져 있지 않을 수 있습니다.",
      hint: "Google Cloud 콘솔 → API 및 서비스 → 'Routes API' 사용 설정 + 키의 API 제한에 추가",
    };
  }
  return {
    ok: false,
    message: `Routes 응답 오류 (HTTP ${res.status}) ${text.slice(0, 160)}`,
  };
}

export async function POST(req: Request) {
  if (!isSettingsEnabled()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON 형식 오류" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "요청 형식 오류" }, { status: 400 });
  }

  const { id } = parsed.data;
  const key = (parsed.data.value ?? "").trim() || resolveKey(id);
  if (!key) {
    return NextResponse.json({
      ok: false,
      message: "키가 비어 있습니다. 값을 넣고 다시 시도하세요.",
    } satisfies TestResult);
  }

  const result =
    id === "YOUTUBE_API_KEY"
      ? await testYoutube(key)
      : id === "KMA_AUTH_KEY"
      ? await testKma(key)
      : id === "GOOGLE_ROUTES_API_KEY"
        ? await testRoutes(key)
        : await testPlaces(key);
  return NextResponse.json(result);
}
