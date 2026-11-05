import { describe, expect, it } from "vitest";
import {
  MAP_WASH,
  MAP_WEATHER_QUIP,
  fallingKind,
} from "@/modules/weather/scene";
import type { WeatherCondition } from "@/types";

const ALL: WeatherCondition[] = [
  "clear",
  "partly",
  "cloudy",
  "rain",
  "shower",
  "sleet",
  "snow",
];

describe("날씨 연출 정의", () => {
  it("모든 날씨에 지도 배경이 있다 — 하나라도 비면 그 날씨에서 연출이 사라진다", () => {
    for (const c of ALL) expect(MAP_WASH[c]).toBeTruthy();
  });

  /**
   * 2026-11-04 오너 지적("지도는 보여야 된다")으로 정한 상한을 **테스트로 박아 둔다.**
   * 글로만 적어 두면 다음에 "좀 더 진하게" 가 들어올 때 아무도 안 본다.
   */
  it("지도 워시의 맨 위 alpha 가 0.18 을 넘지 않는다", () => {
    for (const c of ALL) {
      const alphas = [...MAP_WASH[c].matchAll(/rgba\([^)]*?,\s*([\d.]+)\)/g)].map(
        (m) => Number(m[1]),
      );
      for (const a of alphas) expect(a).toBeLessThanOrEqual(0.18);
    }
  });
});

describe("fallingKind", () => {
  it("비 계열은 비가 내린다", () => {
    expect(fallingKind("rain")).toBe("rain");
    expect(fallingKind("shower")).toBe("rain");
  });

  it("눈 계열은 눈이 내린다 — 진눈깨비도 점 쪽이 더 비슷하다", () => {
    expect(fallingKind("snow")).toBe("snow");
    expect(fallingKind("sleet")).toBe("snow");
  });

  it("맑음·구름은 아무것도 안 내린다", () => {
    expect(fallingKind("clear")).toBeNull();
    expect(fallingKind("partly")).toBeNull();
    expect(fallingKind("cloudy")).toBeNull();
  });

  it("날씨를 모르면 아무것도 안 내린다 — 지어내지 않는다", () => {
    expect(fallingKind(null)).toBeNull();
  });
});

describe("지도 한마디", () => {
  it("내리는 날씨에는 전부 한마디가 있다", () => {
    for (const c of ALL) {
      if (fallingKind(c)) expect(MAP_WEATHER_QUIP[c]).toBeTruthy();
    }
  });

  it("한마디는 **장식이지 기능이 아니다** — 없는 날씨가 있어도 정상", () => {
    // partly/cloudy 에는 일부러 없다. 할 말이 없는데 억지로 띄우면 잔소리가 된다.
    expect(MAP_WEATHER_QUIP.cloudy).toBeUndefined();
    expect(MAP_WEATHER_QUIP.partly).toBeUndefined();
  });
});
