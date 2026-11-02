// [날씨] Open-Meteo 응답 → 날짜별 요약. (W3)
//
// 왜 이걸 바닥에 깔았나
//   기상청 단기예보는 ① **활용신청**이 승인돼야 열리고 ② **3일치**뿐이다.
//   둘 다 우리가 어쩔 수 없는 조건이라, 날씨가 "오너가 신청을 마쳐야 보이는 기능"이 됐다.
//   Open-Meteo 는 키가 없고 16일치를 준다 — 앱이 혼자 설 수 있는 바닥이 된다.
//   기상청은 그 위에 **덮어쓰는** 역할로 돌린다(국내 단기 정확도). merge.ts 참고.
//
// 순수함수만 둔다 — 네트워크는 API 라우트가 담당한다(kma.ts 와 같은 규칙).
import type { DayWeather, WeatherCondition } from "@/types";

/** Open-Meteo 가 주는 예보 일수(오늘 포함). 즉 오늘 + 15일. */
export const OPEN_METEO_DAYS = 16;

/** 과거로 돌려주는 일수. 우리는 안 쓰지만 범위를 자를 때 하한이 된다. */
export const OPEN_METEO_PAST_DAYS = 92;

export const OPEN_METEO_ENDPOINT = "https://api.open-meteo.com/v1/forecast";

/** 우리가 요청하는 일별 항목. 순서가 곧 아래 파싱의 전제다. */
export const OPEN_METEO_DAILY = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_probability_max",
] as const;

/** Open-Meteo 일별 블록. 각 배열은 time 과 길이가 같다. */
export interface OpenMeteoDaily {
  time?: string[];
  weather_code?: (number | null)[];
  temperature_2m_max?: (number | null)[];
  temperature_2m_min?: (number | null)[];
  precipitation_probability_max?: (number | null)[];
}

/**
 * WMO 날씨코드 → 우리 표현.
 *
 * 기상청은 PTY(강수형태)와 SKY(하늘상태) **둘**로 말하는데 WMO 는 한 숫자로 말한다.
 * 그래서 "비가 오는데 하늘은 흐림" 같은 조합이 하나로 합쳐진다 — 강수가 있으면 강수가 이긴다.
 * 표를 못 읽은 코드는 **null** 로 둔다. 모르면 모른다고 해야지 맑음으로 때우면 안 된다.
 */
export function conditionFromWmo(code: number): WeatherCondition | null {
  if (code === 0 || code === 1) return "clear"; // 맑음 / 대체로 맑음
  if (code === 2) return "partly"; // 구름 조금
  if (code === 3) return "cloudy"; // 흐림
  if (code === 45 || code === 48) return "cloudy"; // 안개 — 하늘은 안 보인다
  if (code === 56 || code === 57) return "sleet"; // 어는 이슬비
  if (code === 66 || code === 67) return "sleet"; // 어는 비
  if (code >= 51 && code <= 65) return "rain"; // 이슬비 · 비
  if (code === 77) return "snow"; // 싸락눈
  if (code >= 71 && code <= 75) return "snow"; // 눈
  if (code === 85 || code === 86) return "snow"; // 소낙눈
  if (code >= 80 && code <= 82) return "shower"; // 소나기
  if (code >= 95 && code <= 99) return "shower"; // 뇌우 — 소나기로 묶는다
  return null;
}

/** 숫자가 아니면(null·undefined·NaN) null 로 떨군다. */
function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * 요청한 날짜들에 대한 요약. 응답에 없는 날짜는 `available: false` 로 내려보낸다
 * (16일 밖 날짜가 여기 해당한다 — 값을 지어내지 않는다).
 */
export function summarizeOpenMeteo(
  daily: OpenMeteoDaily | null | undefined,
  dates: string[],
): DayWeather[] {
  const index = new Map<string, number>();
  (daily?.time ?? []).forEach((d, i) => index.set(d, i));

  return dates.map((date) => {
    const i = index.get(date);
    if (i === undefined) {
      return {
        date,
        available: false,
        condition: null,
        tempMin: null,
        tempMax: null,
        pop: null,
      };
    }

    const condition = (() => {
      const code = num(daily?.weather_code?.[i]);
      return code === null ? null : conditionFromWmo(code);
    })();
    const tempMin = num(daily?.temperature_2m_min?.[i]);
    const tempMax = num(daily?.temperature_2m_max?.[i]);
    const pop = num(daily?.precipitation_probability_max?.[i]);

    // 날짜 칸은 있는데 값이 전부 비었으면 "있다"고 말하지 않는다.
    const hasAny =
      condition !== null || tempMin !== null || tempMax !== null || pop !== null;

    return {
      date,
      available: hasAny,
      condition,
      tempMin,
      tempMax,
      pop,
    };
  });
}

/** `YYYY-MM-DD` 에 일수를 더한다. **UTC로 계산한다** — 로컬 시간으로 하면 하루가 밀린다. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 한국 기준 오늘 `YYYY-MM-DD`. 서버가 어느 시간대에 있든 같은 답이 나와야 한다. */
export function todayKst(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export interface DateRange {
  start: string;
  end: string;
}

/**
 * 요청 날짜들을 Open-Meteo 가 받아주는 창으로 **잘라서** 범위를 만든다.
 *
 * 🚨 이걸 안 하면 조용히 전부 잃는다. Open-Meteo 는 범위가 창 밖으로 한 칸만 나가도
 *   **요청 전체를 400** 으로 거절한다("end_date is out of allowed range").
 *   그러면 창 안에 있던 가까운 날짜 날씨까지 같이 사라진다 —
 *   한 달 뒤 여행을 만들면 오늘·내일 날씨도 안 뜨는 식이다. 실제로 그렇게 터졌다.
 *
 * 창에 걸치는 날짜가 하나도 없으면 **null** 을 돌려준다(부르지 말라는 뜻).
 */
export function openMeteoRange(
  dates: string[],
  today: string = todayKst(),
): DateRange | null {
  const min = addDays(today, -OPEN_METEO_PAST_DAYS);
  const max = addDays(today, OPEN_METEO_DAYS - 1);

  const inWindow = dates.filter((d) => d >= min && d <= max).sort();
  if (inWindow.length === 0) return null;

  return { start: inWindow[0]!, end: inWindow[inWindow.length - 1]! };
}

/** Open-Meteo 호출 주소. 키가 들어가지 않는다는 점이 이 함수의 요점이다. */
export function openMeteoUrl(
  lat: number,
  lng: number,
  range: DateRange,
): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    daily: OPEN_METEO_DAILY.join(","),
    timezone: "Asia/Seoul",
    start_date: range.start,
    end_date: range.end,
  });
  return `${OPEN_METEO_ENDPOINT}?${params.toString()}`;
}
