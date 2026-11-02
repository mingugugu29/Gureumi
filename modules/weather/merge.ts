// [날씨] 두 출처를 겹쳐 쓴다. (W3)
//
// 바닥은 Open-Meteo(키 없음·16일), 그 위에 기상청(국내·3일)을 덮는다.
// 규칙은 하나뿐이다: **덮는 쪽에 예보가 실제로 있을 때만 덮는다.**
//   기상청이 3일 뒤를 모른다고 해서 Open-Meteo 가 아는 값까지 지우면 안 된다.
import type { DayWeather } from "@/types";

/** 어느 출처에서 온 값인지. 화면에 쓰지는 않지만 디버깅·설명에 쓴다. */
export type WeatherSource = "kma" | "open-meteo" | "none";

export interface MergedDay extends DayWeather {
  source: WeatherSource;
}

/**
 * `base` 위에 `overlay` 를 덮는다.
 *
 * - overlay 에 그 날짜가 있고 `available` 이면 → overlay 가 이긴다
 * - 아니면 base 를 그대로 쓴다(base 도 없으면 "예보 없음"으로 남는다)
 *
 * 날짜 순서와 개수는 **base 기준**이다. 화면이 요청한 날짜 수와 같아야 한다.
 */
export function mergeDays(
  base: DayWeather[],
  overlay: DayWeather[] = [],
  overlaySource: WeatherSource = "kma",
  baseSource: WeatherSource = "open-meteo",
): MergedDay[] {
  const top = new Map(overlay.map((d) => [d.date, d]));

  return base.map((day) => {
    const better = top.get(day.date);
    if (better?.available) return { ...better, source: overlaySource };
    return { ...day, source: day.available ? baseSource : "none" };
  });
}
