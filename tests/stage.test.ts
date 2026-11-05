import { describe, expect, it } from "vitest";
import {
  DAYPART_LABEL,
  currentDaypart,
  daypartOf,
  isSleepyHour,
  type Daypart,
} from "@/modules/companion/daypart";
import {
  WEATHER_LABEL,
  coverLayer,
  daypartLayer,
  orbHeightFor,
  orbToneFor,
  propFor,
  weatherLayer,
} from "@/modules/companion/stage";
import type { WeatherCondition } from "@/types";

const ALL_WEATHER: WeatherCondition[] = [
  "clear",
  "partly",
  "cloudy",
  "rain",
  "shower",
  "sleet",
  "snow",
];

const ALL_DAYPARTS: Daypart[] = [
  "dawn",
  "morning",
  "afternoon",
  "sunset",
  "night",
];

describe("시간대", () => {
  it("하루를 다섯 토막으로 나눈다", () => {
    expect(daypartOf(6)).toBe("dawn");
    expect(daypartOf(9)).toBe("morning");
    expect(daypartOf(14)).toBe("afternoon");
    expect(daypartOf(18)).toBe("sunset");
    expect(daypartOf(23)).toBe("night");
    expect(daypartOf(2)).toBe("night");
  });

  it("경계가 겹치거나 비지 않는다 — 0~23 어느 시각도 토막이 하나씩 있다", () => {
    for (let h = 0; h < 24; h++) {
      expect(ALL_DAYPARTS).toContain(daypartOf(h));
    }
  });

  it("이상한 값이 와도 터지지 않는다", () => {
    expect(ALL_DAYPARTS).toContain(daypartOf(Number.NaN));
  });

  it("밤·새벽에는 졸린 시간이다", () => {
    expect(isSleepyHour("night")).toBe(true);
    expect(isSleepyHour("dawn")).toBe(true);
    expect(isSleepyHour("afternoon")).toBe(false);
  });

  it("모든 토막에 이름이 있다", () => {
    for (const d of ALL_DAYPARTS) expect(DAYPART_LABEL[d]).toBeTruthy();
  });

  it("보는 사람의 시간을 쓴다 (UTC 가 아니라)", () => {
    const at9 = new Date(2026, 10, 5, 9, 0, 0);
    expect(currentDaypart(at9)).toBe("morning");
  });
});

describe("소품 — 날씨가 정한다", () => {
  it("맑으면 선글라스", () => {
    expect(propFor("clear")).toBe("sunglasses");
  });

  it("젖는 날씨는 우산 (비·소나기·진눈깨비)", () => {
    expect(propFor("rain")).toBe("umbrella");
    expect(propFor("shower")).toBe("umbrella");
    expect(propFor("sleet")).toBe("umbrella");
  });

  it("눈은 목도리다 — 피하는 것보다 추운 게 먼저다", () => {
    expect(propFor("snow")).toBe("scarf");
  });

  it("구름·흐림·모름에는 아무것도 걸치지 않는다 — 없는 날씨를 지어내지 않는다", () => {
    expect(propFor("partly")).toBe("none");
    expect(propFor("cloudy")).toBe("none");
    expect(propFor(null)).toBe("none");
  });
});

describe("무대 — 하늘과 얹히는 것", () => {
  it("모든 날씨에 이름이 있다", () => {
    for (const c of ALL_WEATHER) expect(WEATHER_LABEL[c]).toBeTruthy();
  });

  it("맑으면 해가 뜨고 구름이 없다", () => {
    expect(weatherLayer("clear")).toEqual({
      clouds: 0,
      falling: null,
      orb: true,
    });
  });

  it("흐릴수록 구름이 많다", () => {
    expect(weatherLayer("partly").clouds).toBeLessThan(
      weatherLayer("cloudy").clouds,
    );
  });

  it("젖는 날씨에는 비가, 눈에는 눈이 내린다", () => {
    expect(weatherLayer("rain").falling).toBe("rain");
    expect(weatherLayer("shower").falling).toBe("rain");
    expect(weatherLayer("snow").falling).toBe("snow");
    expect(weatherLayer("sleet").falling).toBe("snow");
  });

  it("비가 오는데 해가 떠 있지 않다", () => {
    for (const c of ["rain", "shower", "sleet", "snow", "cloudy"] as const) {
      expect(weatherLayer(c).orb).toBe(false);
    }
  });

  it("날씨를 모르면 아무것도 얹지 않는다", () => {
    expect(weatherLayer(null)).toEqual({
      clouds: 0,
      falling: null,
      orb: false,
    });
  });
});

describe("표지 무대 — 시간이 바탕, 날씨는 얹힌다", () => {
  it("날씨를 모르면 시간대만으로 그린다 (비·눈 없음)", () => {
    for (const d of ALL_DAYPARTS) {
      const layer = coverLayer(d, null);
      expect(layer).toEqual(daypartLayer(d));
      expect(layer.falling).toBeNull();
    }
  });

  it("날씨를 알면 그 날씨가 얹힌다", () => {
    expect(coverLayer("afternoon", "rain").falling).toBe("rain");
    expect(coverLayer("afternoon", "snow").falling).toBe("snow");
  });

  it("맑은 밤에도 달은 뜬다 — 날씨가 가리지 않는 한 하늘에 뭔가 있다", () => {
    expect(coverLayer("night", "clear").orb).toBe(true);
  });

  it("비 오는 밤에는 달이 없다", () => {
    expect(coverLayer("night", "rain").orb).toBe(false);
  });
});

/**
 * 2026-11-05 — 하늘 **면**을 걷어낸 뒤(오너: "테두리를 없애고 그냥 구름이나 해만 떠 있게"),
 * 시간을 말하는 수단은 **해의 색과 높이** 뿐이다. 그래서 여기서 센다.
 */
describe("해 — 하늘 면이 없어진 뒤 시간을 말하는 유일한 수단", () => {
  it("밤에는 달이다", () => {
    expect(orbToneFor("night")).toBe("moon");
  });

  it("새벽·노을은 따뜻한 빛이다 — 같은 해라도 색이 다르면 시간이 읽힌다", () => {
    expect(orbToneFor("dawn")).toBe("warm");
    expect(orbToneFor("sunset")).toBe("warm");
  });

  it("아침·낮은 해다", () => {
    expect(orbToneFor("morning")).toBe("sun");
    expect(orbToneFor("afternoon")).toBe("sun");
  });

  it("세 톤이 모두 쓰인다 — 하나라도 안 쓰이면 시간 구분이 그만큼 사라진다", () => {
    const tones = new Set(ALL_DAYPARTS.map(orbToneFor));
    expect(tones).toEqual(new Set(["sun", "warm", "moon"]));
  });

  it("새벽·노을의 해가 한낮보다 낮게 걸린다", () => {
    expect(orbHeightFor("sunset")).toBeGreaterThan(orbHeightFor("afternoon"));
    expect(orbHeightFor("dawn")).toBeGreaterThan(orbHeightFor("morning"));
  });

  it("높이는 0~1 안이다 (화면 밖으로 나가지 않는다)", () => {
    for (const d of ALL_DAYPARTS) {
      expect(orbHeightFor(d)).toBeGreaterThanOrEqual(0);
      expect(orbHeightFor(d)).toBeLessThanOrEqual(1);
    }
  });
});
