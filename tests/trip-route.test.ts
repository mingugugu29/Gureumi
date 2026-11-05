import { describe, expect, it } from "vitest";
import {
  applyMeasuredLegs,
  dayDistanceM,
  routeLegs,
  routePoints,
  sumLegs,
} from "@/modules/trip/route";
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

  it("이동 시간을 함께 돌려준다 — 기본은 도보 추정치", () => {
    const legs = routeLegs(stops());
    expect(legs[0].minutes).toBeGreaterThanOrEqual(1);
    expect(legs[0].mode).toBe("walk");
    expect(legs[0].source).toBe("estimate");
  });

  it("차로 바꾸면 같은 거리에 더 짧은 시간이 나온다", () => {
    const walk = routeLegs(stops(), base, "walk");
    const drive = routeLegs(stops(), base, "drive");
    expect(drive[0].distanceM).toBe(walk[0].distanceM);
    expect(drive[0].minutes).toBeLessThan(walk[0].minutes);
  });
});

describe("routePoints", () => {
  it("base가 있으면 맨 앞에 붙고, 구간 수는 지점 수 - 1", () => {
    const points = routePoints(stops(), base);
    expect(points).toHaveLength(4);
    expect(points[0]).toEqual(base);
    expect(points).toHaveLength(routeLegs(stops(), base).length + 1);
  });

  it("정렬키 순서를 따른다", () => {
    const shuffled = [stops()[2], stops()[0], stops()[1]];
    expect(routePoints(shuffled)).toEqual(routePoints(stops()));
  });
});

describe("applyMeasuredLegs", () => {
  const legs = () => routeLegs(stops(), base);

  it("개수가 맞으면 거리·시간을 덮고 출처가 routes 로 바뀐다", () => {
    const measured = [
      { distanceM: 500, minutes: 7 },
      { distanceM: 600, minutes: 8 },
      { distanceM: 700, minutes: 9 },
    ];
    const out = applyMeasuredLegs(legs(), measured);
    expect(out.map((l) => l.distanceM)).toEqual([500, 600, 700]);
    expect(out.map((l) => l.minutes)).toEqual([7, 8, 9]);
    expect(out.every((l) => l.source === "routes")).toBe(true);
    // 구간의 정체(어디서 어디로)는 건드리지 않는다
    expect(out.map((l) => l.toStopId)).toEqual(legs().map((l) => l.toStopId));
  });

  it("개수가 어긋나면 아무것도 덮지 않는다", () => {
    const out = applyMeasuredLegs(legs(), [{ distanceM: 500, minutes: 7 }]);
    expect(out).toEqual(legs());
  });

  it("실측이 없으면 그대로", () => {
    expect(applyMeasuredLegs(legs(), null)).toEqual(legs());
    expect(applyMeasuredLegs(legs(), undefined)).toEqual(legs());
  });
});

describe("sumLegs", () => {
  it("구간이 없으면 null", () => {
    expect(sumLegs([])).toBeNull();
  });

  it("거리·시간을 더한다", () => {
    const total = sumLegs(routeLegs(stops(), base))!;
    expect(total.distanceM).toBeGreaterThan(0);
    expect(total.minutes).toBeGreaterThan(0);
    expect(total.source).toBe("estimate");
  });

  it("한 구간이라도 추정이면 합계는 추정이다", () => {
    const legs = routeLegs(stops(), base);
    const mixed = [{ ...legs[0], source: "routes" as const }, ...legs.slice(1)];
    expect(sumLegs(mixed)!.source).toBe("estimate");
  });

  it("전부 실측이면 합계도 실측", () => {
    const measured = routeLegs(stops(), base).map((l) => ({
      ...l,
      source: "routes" as const,
    }));
    expect(sumLegs(measured)!.source).toBe("routes");
  });
});
