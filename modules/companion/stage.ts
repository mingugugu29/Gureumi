// [동행] 구르미가 서 있는 **작은 무대** — 하늘·구름·내리는 것·소품. (2026-11-05 오너 지시)
//
// 순수 데이터·함수만 있다. 그리는 건 `components/companion/GurumiStage.tsx` 가 한다.
//
// 왜 무대를 따로 만드나 (오너: "화면 자체에서 비가 오잖아, 근데 구르미의 배경이 변하는 거야")
//   그전에는 비가 **화면 전체**(글자 뒤)와 **지도 위** 두 군데에 내렸다. 화면 전체 연출은
//   글자 뒤에서 움직이는 것이라 읽기를 방해하고, 그래서 자꾸 옅게 눌러야 했다 —
//   옅게 누르면 또 잘 안 보여서 "있으나 마나"가 된다(2026-11-04 에 그 줄타기를 했다).
//   날씨를 **캐릭터 한 마리에 모으면** 그 줄타기가 사라진다. 작은 상자 안이니 진해도 되고,
//   글자와 겹치지 않으니 방해하지 않는다. 같은 연출을 더 적은 면적으로 더 세게 쓰는 셈이다.
//   → 그래서 화면 배경 연출(`WeatherScene`)은 **없앴다.** 지도 위 비는 남는다(오너 결정).
//
// 🎨 색은 **고정 hex** 다. 해·구름·빗방울은 테마를 따라 도는 면이 아니라 하늘에 뜬
//   물건이라, 라이트/다크 어느 쪽에서도 같은 물건이어야 한다.
import type { WeatherCondition } from "@/types";
import type { Daypart } from "./daypart";

// ──────────────────────────────────────────────────────────────
// 소품
// ──────────────────────────────────────────────────────────────

/** 구르미가 걸치는 것. 날씨가 정한다 — 기분과 **따로 논다**(아래 propFor 주석). */
export type StageProp = "none" | "umbrella" | "sunglasses" | "scarf";

/**
 * 날씨 → 소품.
 *
 * 기분(`mood.ts`)과 **분리해 둔 이유**가 중요하다. 기분은 우선순위 싸움을 한다 —
 *   "내일 출발이야"가 "날씨 맑네"보다 할 말이 많아서 기분 자리는 날짜가 자주 이긴다.
 *   그런데 소품은 싸울 이유가 없다. *내일 출발인데 맑은 날* 이면 설레는 얼굴로
 *   선글라스를 쓰면 그만이다. 둘을 한 값으로 묶으면 그 조합이 표현되지 않는다.
 *
 * 눈에 우산이 아니라 **목도리**인 이유: 눈은 피하는 것보다 추운 게 먼저다.
 *   진눈깨비는 젖으므로 우산 쪽이다.
 */
export function propFor(condition: WeatherCondition | null): StageProp {
  switch (condition) {
    case "clear":
      return "sunglasses";
    case "rain":
    case "shower":
    case "sleet":
      return "umbrella";
    case "snow":
      return "scarf";
    default:
      // 구름많음·흐림·모름 — 걸칠 이유가 없다. 없는 날씨에 소품을 지어내지 않는다.
      return "none";
  }
}

// ──────────────────────────────────────────────────────────────
// 떠 있는 것 — 하늘 "면"은 없다
// ──────────────────────────────────────────────────────────────
//
// 🪟 2026-11-05 (오너: *"배경의 테두리를 없애고 그냥 구름이나 해 이런 것만 떠 있게 해줘"*)
//   처음엔 둥근 상자에 하늘을 칠하고 그 안에 구르미를 세웠다. 창문 같아서 예뻤지만,
//   **상자 자체가 화면에 하나 더 생긴 물건**이었다 — 카드 안에 또 카드, 표지에 또 액자.
//   지금은 면도 테두리도 없고 **해·구름·비만 공중에 떠 있다.**
//
//   ⚠️ 그래서 **하늘색으로 시간을 말할 수 없게 됐다**(그 수단이 사라졌다).
//      시간은 이제 **해의 색과 높이, 밤의 달과 별**이 말한다(`orbToneFor`).
//      날씨는 구름 수·내리는 것·소품이 말한다 — 원래도 그쪽이 더 많이 말하고 있었다.

/** 공중에 뜨는 것들. */
export interface StageLayer {
  /** 떠 있는 구름 수(0~3). 많을수록 흐리다. */
  clouds: 0 | 1 | 2 | 3;
  /** 내리는 것. 없으면 null. */
  falling: "rain" | "snow" | null;
  /** 해(달)가 떠 있나 — 맑을 때만. 밤에는 달이 된다(`orbToneFor`). */
  orb: boolean;
}

/**
 * 해가 어떤 빛인가. 하늘 면이 사라진 뒤 **시간을 말하는 거의 유일한 수단**이다.
 *   · `sun`  — 한낮의 흰노랑
 *   · `warm` — 새벽·노을의 주황. 같은 해인데 색이 다르면 사람은 시간을 읽는다
 *   · `moon` — 밤. 이때만 별도 같이 뜬다
 */
export type OrbTone = "sun" | "warm" | "moon";

export function orbToneFor(daypart: Daypart): OrbTone {
  if (daypart === "night") return "moon";
  if (daypart === "dawn" || daypart === "sunset") return "warm";
  return "sun";
}

/** 해가 하늘 어디쯤 떠 있나(0 = 머리 꼭대기, 1 = 지평선). 낮이 높고 새벽·노을이 낮다. */
export function orbHeightFor(daypart: Daypart): number {
  switch (daypart) {
    case "dawn":
    case "sunset":
      return 0.72; // 낮게 걸린 해
    case "morning":
      return 0.34;
    case "night":
      return 0.18; // 달은 높이 둔다 — 낮게 두면 구르미와 겹친다
    default:
      return 0.14;
  }
}

/** 날씨 → 무대 위에 얹을 것. 모르면 **아무것도 얹지 않는다**(지어내지 않는다). */
export function weatherLayer(
  condition: WeatherCondition | null,
): StageLayer {
  switch (condition) {
    case "clear":
      return { clouds: 0, falling: null, orb: true };
    case "partly":
      return { clouds: 1, falling: null, orb: true };
    case "cloudy":
      return { clouds: 3, falling: null, orb: false };
    case "rain":
      return { clouds: 2, falling: "rain", orb: false };
    case "shower":
      return { clouds: 3, falling: "rain", orb: false };
    case "sleet":
      return { clouds: 2, falling: "snow", orb: false };
    case "snow":
      return { clouds: 2, falling: "snow", orb: false };
    default:
      return { clouds: 0, falling: null, orb: false };
  }
}

/**
 * 표지용 — 시간대만 아는 상태의 무대.
 * 날씨를 모르니 **구름도 비도 없다.** 해/달만 뜬다(밤이면 달).
 */
export function daypartLayer(daypart: Daypart): StageLayer {
  return { clouds: daypart === "dawn" ? 1 : 0, falling: null, orb: true };
}

/**
 * 표지 — 시간대에 날씨를 얹는다.
 *
 * 시간은 늘 알 수 있고 날씨는 알 때만 안다. 그래서 **시간이 바닥**이고(해의 색·높이),
 *   날씨를 알게 되면 그 위에 구름과 비가 더해진다.
 */
export function coverLayer(
  daypart: Daypart,
  condition: WeatherCondition | null,
): StageLayer {
  if (!condition) return daypartLayer(daypart);
  const w = weatherLayer(condition);
  // 맑은 밤에도 달은 떠야 한다 — `orb` 는 날씨가 가리지 않는 한 시간대를 따른다.
  return { ...w, orb: w.orb || (w.clouds === 0 && w.falling === null) };
}

/** 접근성 라벨용 한 마디. 모르면 null — 모르는 걸 읽어 줄 수는 없다. */
export const WEATHER_LABEL: Record<WeatherCondition, string> = {
  clear: "맑음",
  partly: "구름 조금",
  cloudy: "흐림",
  rain: "비",
  shower: "소나기",
  sleet: "진눈깨비",
  snow: "눈",
};
