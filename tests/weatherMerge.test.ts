import { describe, expect, it } from "vitest";
import { mergeDays } from "@/modules/weather/merge";
import type { DayWeather } from "@/types";

function day(date: string, available: boolean, tempMax: number | null = null): DayWeather {
  return {
    date,
    available,
    condition: available ? "clear" : null,
    tempMin: null,
    tempMax,
    pop: null,
  };
}

describe("mergeDays", () => {
  const base = [day("2026-11-07", true, 10), day("2026-11-08", true, 11)];

  it("덮는 쪽에 예보가 있으면 덮는 쪽이 이긴다", () => {
    const out = mergeDays(base, [day("2026-11-07", true, 99)]);
    expect(out[0].tempMax).toBe(99);
    expect(out[0].source).toBe("kma");
  });

  it("덮는 쪽이 '예보 없음'이면 바닥 값을 지우지 않는다", () => {
    const out = mergeDays(base, [day("2026-11-08", false)]);
    expect(out[1].tempMax).toBe(11);
    expect(out[1].source).toBe("open-meteo");
  });

  it("덮을 게 아예 없으면 전부 바닥 값", () => {
    const out = mergeDays(base);
    expect(out.map((d) => d.source)).toEqual(["open-meteo", "open-meteo"]);
  });

  it("날짜 순서와 개수는 바닥 기준 — 화면이 요청한 그대로", () => {
    const out = mergeDays(base, [day("2026-12-25", true, 1)]);
    expect(out.map((d) => d.date)).toEqual(["2026-11-07", "2026-11-08"]);
    expect(out).toHaveLength(2);
  });

  it("둘 다 모르는 날은 source 가 none", () => {
    const out = mergeDays([day("2027-05-01", false)], []);
    expect(out[0].source).toBe("none");
    expect(out[0].available).toBe(false);
  });

  it("바닥을 건드리지 않는다(새 배열을 돌려준다)", () => {
    const original = JSON.parse(JSON.stringify(base));
    mergeDays(base, [day("2026-11-07", true, 99)]);
    expect(base).toEqual(original);
  });
});
