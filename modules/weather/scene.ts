// [날씨] 날씨를 "어떻게 보여줄지"의 정의. (W4 — 지도 날씨 이스터에그)
//
// 왜 모듈로 떼어냈나
//   같은 날씨를 여러 군데가 그린다. 정의를 그 수만큼 적어 두면, 비 색을 한 번 고쳤을 때
//   한 군데만 옛날 비가 내린다. 그래서 "무슨 날씨가 무슨 그림인가"는 한 곳에만 둔다.
//
// 📍 지금 이 파일을 보는 곳은 **지도 위 연출(MapWeather) 하나**다.
//   화면 배경 연출은 없앴고(아래 주석), 구르미 무대는 자기 정의를 따로 갖는다
//   (`modules/companion/stage.ts` — 72px 짜리 상자라 방울 크기부터 다르다).
//
// 순수 데이터만 있다. 의존성 0.
import type { WeatherCondition } from "@/types";

// ⚠️ 화면 전체 배경 워시(`WEATHER_WASH`)는 **2026-11-05 에 없앴다.**
//   날씨 연출이 구르미 무대(`modules/companion/stage.ts`)로 옮겨 가면서 화면 배경
//   연출을 끄기로 했고(오너 결정), 그러면서 쓰는 데가 사라졌다.
//   무대 쪽 색은 거기 있고, 여기 남은 건 **지도 위** 연출뿐이다.

/**
 * 지도 위에 까는 색. **지도가 먼저 보여야 한다** — 날씨는 거기 얹히는 기척일 뿐이다.
 *
 * 2026-11-04 오너 지적으로 전부 내렸다("비 내리는 건 좋은데 지도는 보여야 된다").
 *   그전 값은 맨 위가 alpha 0.42~0.46 이어서, 비 오는 날 지도를 열면 도로와 지명이
 *   먹색 유리 뒤로 들어갔다. 연출이 기능을 가리면 그건 실패다(MapWeather 머리말).
 *
 * 📏 **상한은 맨 위 alpha 0.18** 이다. 이 선을 넘기려면 실제 지도 타일 위에서
 *   도로 이름이 읽히는지 확인하고 넘길 것 — 숫자만 보고 올리면 또 같은 일이 난다.
 *   화면 아래로 갈수록 0에 가깝게 빠져서, 지도 가운데(보통 핀이 있는 곳)는 거의 맨살이다.
 */
export const MAP_WASH: Record<WeatherCondition, string> = {
  clear:
    "radial-gradient(70% 55% at 72% -8%, rgba(255,214,102,0.16), transparent 70%)",
  partly:
    "radial-gradient(70% 55% at 72% -8%, rgba(226,232,240,0.18), transparent 70%)",
  cloudy:
    "linear-gradient(180deg, rgba(120,134,158,0.16), rgba(120,134,158,0.02) 55%)",
  rain: "linear-gradient(180deg, rgba(56,70,96,0.16), rgba(56,70,96,0.02) 55%)",
  shower:
    "linear-gradient(180deg, rgba(40,52,76,0.18), rgba(40,52,76,0.03) 55%)",
  sleet:
    "linear-gradient(180deg, rgba(90,106,132,0.15), rgba(90,106,132,0.02) 55%)",
  snow: "linear-gradient(180deg, rgba(196,226,248,0.18), rgba(196,226,248,0.03) 55%)",
};

// ──────────────────────────────────────────────────────────────
// 내리는 것 — 빗방울 / 눈송이 한 벌
// ──────────────────────────────────────────────────────────────
//
// 왜 선이 아니라 **방울**인가 (2026-11-04)
//   전에는 기울어진 선을 `repeating-linear-gradient` 로 깔았다. 반복 배경은 틈 없이
//   이어지기 때문에, 농도를 올리면 비가 아니라 **빗살무늬 커튼**이 된다 —
//   지도 전체에 무늬가 씌워져서 그 아래가 안 보였다. 오너의 말이 정확했다:
//   원하는 건 "투명한 빗방울이 뚝뚝" 이다.
//
//   그래서 타일 하나에 방울 하나씩만 두는 `radial-gradient` 세 겹으로 바꿨다.
//   타일이 크면(≈120~210px) 방울 사이가 비고, 그 빈 자리로 지도가 그대로 보인다.
//   세 겹을 쓰는 이유는 농도가 아니라 **깊이**다 — 아래 travel 이 달라서 세 겹이
//   서로 다른 속도로 떨어진다. 한 겹이면 전부 같은 속도라 판 하나가 내려가는 것처럼 보인다.

export interface FallingLayers {
  /** background-image — 타일당 방울 하나. */
  image: string;
  size: string;
  position: string;
  /**
   * 한 바퀴 도는 거리. **타일 높이와 같아야** 이어진다 —
   *   어긋나면 한 바퀴마다 방울이 순간이동한다.
   */
  travel: string;
}

/**
 * 빗방울. 세로로 늘인 타원 = 떨어지는 중인 물방울.
 *
 * 색이 **중간톤 파랑**인 이유: 처음엔 흰빛(rgba(226,238,255,…))으로 뒀는데,
 *   지도 타일이 흰색·연회색이라 흰 방울은 거기 그대로 묻혀서 아무것도 안 보였다.
 *   밝은 바탕에서도 어두운 바탕에서도 읽히려면 양쪽 중간 밝기여야 한다.
 *   (실제로 비는 밝은 하늘을 배경으로 보면 어둡게 보인다 — 물리적으로도 이쪽이 맞다.)
 *
 * 농도를 올려서 보이게 만들지 않은 것도 같은 이유다 — 농도로 해결하면
 *   지도를 덮는 쪽으로 다시 돌아간다. 보이게 하는 건 **대비**이지 농도가 아니다.
 */
export const RAIN_DROPS: FallingLayers = {
  // 굵기는 1.5px 를 넘지 않는다 — 2.4px 로 뒀더니 빗방울이 아니라 **빗줄기**로 보였다
  //   (2026-11-04 오너: "비가 너무 굵어"). 비는 가늘고 긴 쪽이 비답다.
  image: [
    "radial-gradient(1.4px 13px at 50% 50%, rgba(78,108,160,0.5) 0%, rgba(78,108,160,0.4) 55%, rgba(78,108,160,0) 100%)",
    "radial-gradient(1.1px 10px at 50% 50%, rgba(100,132,184,0.4) 0%, rgba(100,132,184,0.32) 55%, rgba(100,132,184,0) 100%)",
    "radial-gradient(0.9px 8px at 50% 50%, rgba(128,156,200,0.3) 0%, rgba(128,156,200,0.24) 55%, rgba(128,156,200,0) 100%)",
  ].join(", "),
  size: "100px 140px, 145px 180px, 80px 110px",
  position: "10px 0, 64px 40px, 120px 70px",
  travel: "140px, 180px, 110px",
};

/** 눈송이. 동그란 점이고 비보다 훨씬 느리게 내린다(아래 애니메이션 길이). */
export const SNOW_FLAKES: FallingLayers = {
  // 눈은 흰색이 맞다 — 다만 흰 지도 위에서 사라지지 않게 테두리 대신 **크기**로 버틴다.
  //   비보다 점이 크고(2.6px) 가장자리가 덜 흐려서, 밝은 바탕에서도 형태가 남는다.
  image: [
    "radial-gradient(2.6px at 50% 50%, rgba(255,255,255,0.95), rgba(214,232,255,0.35) 60%, rgba(214,232,255,0) 100%)",
    "radial-gradient(2px at 50% 50%, rgba(255,255,255,0.85), rgba(214,232,255,0.3) 60%, rgba(214,232,255,0) 100%)",
    "radial-gradient(1.4px at 50% 50%, rgba(255,255,255,0.7), rgba(214,232,255,0) 100%)",
  ].join(", "),
  size: "110px 140px, 160px 190px, 80px 110px",
  position: "0 0, 60px 50px, 120px 20px",
  travel: "140px, 190px, 110px",
};

/** 우리가 아는 날씨 값 전부 — 미리보기 쿼리를 검증할 때 쓴다. */
export const WEATHER_CONDITIONS: readonly WeatherCondition[] = [
  "clear",
  "partly",
  "cloudy",
  "rain",
  "shower",
  "sleet",
  "snow",
];

/**
 * 주소창에서 온 문자열이 우리가 아는 날씨인가.
 *
 * 쓰이는 곳은 **연출 미리보기(`?sky=`)** 한 곳뿐이다. 왜 필요한가:
 *   비·눈 연출은 그날 예보가 비일 때만 나온다. 그래서 "비가 어떻게 보이나"를 확인하려면
 *   비 오는 날을 기다리거나, 코드를 비로 고정했다가 되돌려야 했다(체크포인트 §3-G ②).
 *   되돌리는 걸 잊으면 맑은 날에 비가 내린다 — 실제로 그럴 뻔한 적이 있어서 장치로 만든다.
 *
 * ⚠️ 이 값은 **연출(배경·지도 위)만** 바꾼다. 날씨 배지·온도·강수확률은 절대 건드리지
 *    않는다 — 그건 예보이고, 예보를 주소창으로 바꿀 수 있으면 그건 예보가 아니다.
 */
export function isWeatherCondition(value: unknown): value is WeatherCondition {
  return WEATHER_CONDITIONS.includes(value as WeatherCondition);
}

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
