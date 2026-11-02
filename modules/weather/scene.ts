// [날씨] 날씨를 "어떻게 보여줄지"의 정의. (W4 — 지도 날씨 이스터에그)
//
// 왜 모듈로 떼어냈나
//   같은 날씨를 **두 군데**가 그린다 — 화면 배경(WeatherScene)과 지도 위(MapWeather).
//   정의를 양쪽에 적어 두면, 비 색을 한 번 고쳤을 때 지도만 옛날 비가 내린다.
//   그래서 "무슨 날씨가 무슨 그림인가"는 여기 한 곳에만 둔다. 컴포넌트는 그리기만 한다.
//
// 순수 데이터만 있다. 의존성 0.
import type { WeatherCondition } from "@/types";

/** 화면 전체에 까는 아주 옅은 배경 워시. 글자 대비를 해치면 안 된다. */
export const WEATHER_WASH: Record<WeatherCondition, string> = {
  clear:
    "radial-gradient(1200px 400px at 70% -10%, rgba(253,224,71,0.18), transparent 60%)",
  partly:
    "radial-gradient(1200px 400px at 70% -10%, rgba(203,213,225,0.28), transparent 60%)",
  cloudy:
    "linear-gradient(180deg, rgba(148,163,184,0.26), rgba(148,163,184,0.04) 42%)",
  rain: "linear-gradient(180deg, rgba(71,85,105,0.30), rgba(71,85,105,0.05) 48%)",
  shower:
    "linear-gradient(180deg, rgba(51,65,85,0.32), rgba(51,65,85,0.05) 48%)",
  sleet:
    "linear-gradient(180deg, rgba(100,116,139,0.28), rgba(100,116,139,0.05) 48%)",
  snow: "linear-gradient(180deg, rgba(186,230,253,0.34), rgba(186,230,253,0.05) 48%)",
};

/**
 * 지도 위에 까는 색. 배경 워시보다 **진하다** — 지도는 흰색·회색 타일이라
 *   옅게 깔면 아무 일도 안 일어난 것처럼 보인다. 대신 지명이 읽혀야 하므로 상한이 있다.
 */
export const MAP_WASH: Record<WeatherCondition, string> = {
  clear:
    "radial-gradient(70% 55% at 72% -8%, rgba(255,214,102,0.34), transparent 70%)",
  partly:
    "radial-gradient(70% 55% at 72% -8%, rgba(226,232,240,0.40), transparent 70%)",
  cloudy:
    "linear-gradient(180deg, rgba(120,134,158,0.34), rgba(120,134,158,0.10) 60%)",
  rain: "linear-gradient(180deg, rgba(56,70,96,0.42), rgba(56,70,96,0.14) 60%)",
  shower:
    "linear-gradient(180deg, rgba(40,52,76,0.46), rgba(40,52,76,0.16) 60%)",
  sleet:
    "linear-gradient(180deg, rgba(90,106,132,0.40), rgba(90,106,132,0.12) 60%)",
  snow: "linear-gradient(180deg, rgba(196,226,248,0.46), rgba(196,226,248,0.14) 60%)",
};

/** 내리는 것이 있는 날씨인가 — 있으면 무엇이 내리는가. */
export const FALLING: Partial<Record<WeatherCondition, "rain" | "snow">> = {
  rain: "rain",
  shower: "rain",
  sleet: "snow", // 진눈깨비는 눈 쪽으로 — 선보다 점이 더 비슷하다
  snow: "snow",
};

/** 지금 뭔가 내리는가. 지도 위 연출을 켤지 판단한다. */
export function fallingKind(
  condition: WeatherCondition | null,
): "rain" | "snow" | null {
  return condition ? (FALLING[condition] ?? null) : null;
}

/**
 * 지도 구석에 띄울 한마디. 이스터에그라 **기능이 아니라 인사**다 —
 *   없어도 아무것도 안 망가지고, 보이면 한 번 웃는 정도.
 */
export const MAP_WEATHER_QUIP: Partial<Record<WeatherCondition, string>> = {
  rain: "☔ 이 날은 우산 챙기세요",
  shower: "🌧️ 소나기가 지나갈 수 있어요",
  sleet: "🌨️ 길이 미끄러울 수 있어요",
  snow: "❄️ 눈 오는 날의 여행",
  clear: "☀️ 걷기 좋은 날이에요",
};
