import { describe, expect, it } from "vitest";
import { dayDistanceM, routeLegs } from "@/modules/trip/route";
import { makePlace, makeStop } from "./helpers";

const base = { lat: 37.5, lng: 127.0 };

/** 위도 0.001 ≈ 111m 간격으로 3곳. */
function stops() {
  return [
    makeStop("A", 1024, { place: makePlace({ location: { lat: 37.501, lng: 127.0 } }) }),
    makeStop("B", 2048, { place: makePlace({ location: { lat: 37.502, lng: 127.0 } }) }),
    makeStop("C", 3072, { place: makePlace({ location: { lat: 37.503, lng: 127.0 } }) }),
  ];
}

describe("dayDistanceM", () => {
  it("방문지가 없으면 null", () => {
    expect(dayDistanceM([])).toBeNull();
  });

  it("방문지가 하나면 0 (base 없을 때)", () => {
    expect(dayDistanceM([stops()[0]])).toBe(0);
  });

  it("방문지를 순서대로 이은 거리", () => {
    const d = dayDistanceM(stops());
    expect(d).toBeGreaterThan(200);
    expect(d).toBeLessThan(250); // 약 111m × 2
  });

  it("base를 주면 숙소에서 첫 방문지까지 구간이 더해진다", () => {
    const withoutBase = dayDistanceM(stops()) as number;
    const withBase = dayDistanceM(stops(), base) as number;
    expect(withBase).toBeGreaterThan(withoutBase);
  });

  it("정렬키 순서를 따르지, 배열 순서를 따르지 않는다", () => {
    const shuffled = [stops()[2], stops()[0], stops()[1]];
    expect(dayDistanceM(shuffled)).toBe(dayDistanceM(stops()));
  });
});

describe("routeLegs", () => {
  it("base가 없으면 방문지 사이 구간만 만든다", () => {
    const legs = routeLegs(stops());
    expect(legs).toHaveLength(2);
    expect(legs[0].fromStopId).toBe("A");
    expect(legs[0].toStopId).toBe("B");
  });

  it("base가 있으면 숙소→첫 방문지 구간이 맨 앞에 붙는다", () => {
    const legs = routeLegs(stops(), base);
    expect(legs).toHaveLength(3);
    expect(legs[0].fromStopId).toBeNull();
    expect(legs[0].toStopId).toBe("A");
  });

  it("방문지가 하나면 base 없이는 구간이 없다", () => {
    expect(routeLegs([stops()[0]])).toHaveLength(0);
  });

  it("도보 시간을 함께 돌려준다", () => {
    const legs = routeLegs(stops());
    expect(legs[0].walkMinutes).toBeGreaterThanOrEqual(1);
  });
});
