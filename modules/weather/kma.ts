// [날씨] 기상청 단기예보 응답 → 날짜별 요약. (W1)
// 순수함수 — 단위 테스트 대상. 네트워크는 API 라우트가 담당한다.
//
// ⚠️ 중요한 한계: 단기예보(getVilageFcst)는 **발표 시점부터 약 3일치**만 준다.
//    한 달 뒤 여행 날짜에는 예보가 아예 없다. 그 경우 available=false 로 내려보내고
//    화면에서 "아직 예보가 나오지 않았어요"라고 솔직히 표시한다. (추정값을 지어내지 않는다)
import type { DayWeather, WeatherCondition } from "@/types";

/** 기상청 응답 item 한 줄. */
export interface VilageFcstItem {
  category: string; // 'SKY' | 'PTY' | 'TMP' | 'TMN' | 'TMX' | 'POP' …
  fcstDate: string; // 'YYYYMMDD'
  fcstTime: string; // 'HHmm'
  fcstValue: string;
}

/** 단기예보가 커버하는 일수(발표일 포함). */
export const FORECAST_DAYS = 3;

/** 예보 발표 시각(정시 기준). 이 중 가장 최근 것을 쓴다. */
const BASE_TIMES = [2, 5, 8, 11, 14, 17, 20, 23];

/** `YYYYMMDD` → `YYYY-MM-DD` */
export function toIsoDate(yyyymmdd: string): string {
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}

/** `YYYY-MM-DD` → `YYYYMMDD` */
export function toKmaDate(iso: string): string {
  return iso.replace(/-/g, "");
}

/**
 * 지금 시각 기준으로 쓸 수 있는 가장 최근 발표(base_date, base_time).
 * 발표 후 자료가 올라오는 데 시간이 걸리므로 10분 여유를 둔다.
 */
export function latestBase(now: Date): { baseDate: string; baseTime: string } {
  const d = new Date(now.getTime() - 10 * 60 * 1000); // 10분 여유
  const hour = d.getHours();

  let chosen = -1;
  for (const t of BASE_TIMES) {
    if (hour >= t) chosen = t;
  }

  // 02시 이전이면 전날 23시 발표
  if (chosen === -1) {
    d.setDate(d.getDate() - 1);
    chosen = 23;
  }

  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return {
    baseDate: `${yyyy}${mm}${dd}`,
    baseTime: `${String(chosen).padStart(2, "0")}00`,
  };
}

/**
 * PTY(강수형태) + SKY(하늘상태) → 우리 표현.
 * PTY가 0(없음)일 때만 SKY를 본다. 비가 오면 하늘상태보다 비가 중요하다.
 */
export function toCondition(pty: number, sky: number): WeatherCondition {
  if (pty === 1) return "rain";
  if (pty === 2) return "sleet";
  if (pty === 3) return "snow";
  if (pty === 4) return "shower";
  if (sky === 3) return "partly";
  if (sky === 4) return "cloudy";
  return "clear";
}

/** 하루를 대표할 시간대 — 한낮(12~15시)을 우선으로 본다. */
function pickRepresentative(times: string[]): string | null {
  const preferred = ["1200", "1300", "1400", "1500"];
  for (const t of preferred) if (times.includes(t)) return t;
  return times.sort()[Math.floor(times.length / 2)] ?? null;
}

/**
 * 기상청 item 목록 → 날짜별 요약.
 * 요청한 날짜 중 예보에 없는 날은 available=false 로 채워 반환한다.
 */
export function summarizeForecast(
  items: VilageFcstItem[],
  requestedDates: string[],
): DayWeather[] {
  // date -> time -> category -> value
  const byDate = new Map<string, Map<string, Map<string, string>>>();
  for (const item of items) {
    const date = toIsoDate(item.fcstDate);
    let times = byDate.get(date);
    if (!times) {
      times = new Map();
      byDate.set(date, times);
    }
    let cats = times.get(item.fcstTime);
    if (!cats) {
      cats = new Map();
      times.set(item.fcstTime, cats);
    }
    cats.set(item.category, item.fcstValue);
  }

  return requestedDates.map((date) => {
    const times = byDate.get(date);
    if (!times || times.size === 0) {
      return {
        date,
        available: false,
        condition: null,
        tempMin: null,
        tempMax: null,
        pop: null,
      };
    }

    const repTime = pickRepresentative([...times.keys()]);
    const rep = repTime ? times.get(repTime) : undefined;
    const condition = rep
      ? toCondition(Number(rep.get("PTY") ?? 0), Number(rep.get("SKY") ?? 1))
      : null;

    // 공식 최저/최고기온(TMN/TMX)을 우선 쓰고, 없을 때만 시간별 기온(TMP)으로 대신한다.
    // 둘을 섞으면 공식값보다 낮은 최저기온이 나올 수 있어 분리해서 모은다.
    let officialMin: number | null = null;
    let officialMax: number | null = null;
    const hourlyTemps: number[] = [];
    let pop: number | null = null;

    for (const cats of times.values()) {
      const tmn = cats.get("TMN");
      const tmx = cats.get("TMX");
      const tmp = cats.get("TMP");
      const p = cats.get("POP");
      if (tmn != null) officialMin = Number(tmn);
      if (tmx != null) officialMax = Number(tmx);
      if (tmp != null) hourlyTemps.push(Number(tmp));
      if (p != null) {
        const v = Number(p);
        pop = pop == null ? v : Math.max(pop, v);
      }
    }

    const tempMin =
      officialMin ?? (hourlyTemps.length ? Math.min(...hourlyTemps) : null);
    const tempMax =
      officialMax ?? (hourlyTemps.length ? Math.max(...hourlyTemps) : null);

    return { date, available: true, condition, tempMin, tempMax, pop };
  });
}
