import { describe, expect, it } from "vitest";
import { EXACT_LIMIT, formatSaving, optimizeOrder } from "@/modules/trip/optimizeOrder";
import { SORT_KEY_STEP } from "@/modules/trip/sortKey";
import type { LatLng, Stop } from "@/types";
import { makePlace, makeStop } from "./helpers";

/** 위도 37.5 줄 위에 경도만 다른 지점(동쪽으로 갈수록 lng 증가). */
function stopAt(id: string, sortKey: number, lng: number, lat = 37.5): Stop {
  return makeStop(id, sortKey, { place: makePlace({ placeId: `p_${id}`, location: { lat, lng } }) });
}
const ids = (stops: readonly Stop[]) => stops.map((s) => s.id);
const BASE: LatLng = { lat: 37.5, lng: 127.0 };

/** 모든 순열의 최단 거리(검산용 — 작은 n 에서만). */
function bruteForceMin(start: LatLng, pts: LatLng[]): number {
  const R = 6_371_000;
  const d = (a: LatLng, b: LatLng) => {
    const toRad = (x: number) => (x * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  let best = Infinity;
  const rec = (cur: LatLng, left: LatLng[], len: number) => {
    if (left.length === 0) {
      best = Math.min(best, len);
      return;
    }
    left.forEach((p, i) => rec(p, [...left.slice(0, i), ...left.slice(i + 1)], len + d(cur, p)));
  };
  rec(start, pts, 0);
  return best;
}

describe("optimizeOrder", () => {
  it("방문지가 없으면 바꿀 게 없다", () => {
    const r = optimizeOrder([], BASE);
    expect(r.changed).toBe(false);
    expect(r.stops).toEqual([]);
    expect(r.beforeM).toBe(0);
  });

  it("1곳은 그대로", () => {
    const r = optimizeOrder([stopAt("A", 1024, 127.1)], BASE);
    expect(r.changed).toBe(false);
    expect(ids(r.stops)).toEqual(["A"]);
  });

  it("숙소가 있으면 숙소에서 가까운 곳부터 간다", () => {
    // 숙소(127.0) → C(127.3) → A(127.1) → B(127.2) 는 되돌아가는 순서
    const stops = [stopAt("C", 1024, 127.3), stopAt("A", 2048, 127.1), stopAt("B", 3072, 127.2)];
    const r = optimizeOrder(stops, BASE);
    expect(r.changed).toBe(true);
    expect(ids(r.stops)).toEqual(["A", "B", "C"]);
    expect(r.afterM).toBeLessThan(r.beforeM);
    expect(r.exact).toBe(true);
  });

  it("정렬키를 1024 간격으로 다시 매긴다", () => {
    const stops = [stopAt("C", 5, 127.3), stopAt("A", 7, 127.1), stopAt("B", 9, 127.2)];
    const r = optimizeOrder(stops, BASE);
    expect(r.stops.map((s) => s.sortKey)).toEqual([SORT_KEY_STEP, 2 * SORT_KEY_STEP, 3 * SORT_KEY_STEP]);
  });

  it("숙소가 없으면 지금 첫 방문지를 고정한다", () => {
    // 첫 곳 B(127.2) 고정 → 남은 A(127.1)·C(127.3) 중 어느 쪽이든 한 번은 되돌아온다
    const stops = [stopAt("B", 1024, 127.2), stopAt("C", 2048, 127.35), stopAt("A", 3072, 127.1)];
    const r = optimizeOrder(stops, null);
    expect(r.stops[0].id).toBe("B");
    // B→C(0.15)→A(0.25) = 0.40 vs B→A(0.1)→C(0.25) = 0.35 → A 먼저
    expect(ids(r.stops)).toEqual(["B", "A", "C"]);
  });

  it("숙소 없이 2곳이면 첫 곳 고정이라 바꿀 수 없다", () => {
    const r = optimizeOrder([stopAt("B", 1024, 127.2), stopAt("A", 2048, 127.1)], null);
    expect(r.changed).toBe(false);
  });

  it("이미 최단이면 바꾸지 않는다(원래 정렬키 유지)", () => {
    const stops = [stopAt("A", 10, 127.1), stopAt("B", 20, 127.2), stopAt("C", 30, 127.3)];
    const r = optimizeOrder(stops, BASE);
    expect(r.changed).toBe(false);
    expect(r.stops.map((s) => s.sortKey)).toEqual([10, 20, 30]);
    expect(r.afterM).toBe(r.beforeM);
  });

  it("모두 같은 좌표면(총거리 0) 바꾸지 않는다", () => {
    const stops = [stopAt("A", 1, 127.1), stopAt("B", 2, 127.1), stopAt("C", 3, 127.1)];
    const r = optimizeOrder(stops, { lat: 37.5, lng: 127.1 });
    expect(r.changed).toBe(false);
    expect(r.beforeM).toBe(0);
  });

  it("같은 거리 순서가 여럿이면 지금 순서를 지킨다", () => {
    // 숙소 양옆 대칭: 서(126.9)·동(127.1). 어느 쪽 먼저든 거리 같음
    const stops = [stopAt("E", 1, 127.1), stopAt("W", 2, 126.9)];
    const r = optimizeOrder(stops, BASE);
    expect(r.changed).toBe(false);
    expect(ids(r.stops)).toEqual(["E", "W"]);
  });

  it("입력 배열을 바꾸지 않는다", () => {
    const stops = [stopAt("C", 1024, 127.3), stopAt("A", 2048, 127.1)];
    const copy = structuredClone(stops);
    optimizeOrder(stops, BASE);
    expect(stops).toEqual(copy);
  });

  it(`${EXACT_LIMIT}곳 이하는 완전탐색 결과가 진짜 최단과 같다`, () => {
    // 흩어진 7곳(결정적 의사난수)
    const pts: [number, number][] = [
      [37.51, 127.03], [37.55, 126.98], [37.49, 127.1], [37.57, 127.0],
      [37.52, 126.92], [37.6, 127.05], [37.47, 126.99],
    ];
    const stops = pts.map(([lat, lng], i) => stopAt(`S${i}`, (i + 1) * 1024, lng, lat));
    const r = optimizeOrder(stops, BASE);
    const want = bruteForceMin(BASE, pts.map(([lat, lng]) => ({ lat, lng })));
    expect(r.exact).toBe(true);
    expect(r.afterM).toBeCloseTo(want, 3);
  });

  it(`${EXACT_LIMIT}곳 계산은 충분히 빠르다(< 50ms, 계획 목표)`, () => {
    const stops = Array.from({ length: EXACT_LIMIT }, (_, i) =>
      stopAt(`S${i}`, (i + 1) * 1024, 127 + ((i * 37) % 11) / 50, 37.5 + ((i * 17) % 7) / 50),
    );
    const t = performance.now();
    optimizeOrder(stops, BASE);
    expect(performance.now() - t).toBeLessThan(50);
  });

  it(`${EXACT_LIMIT}곳 초과는 휴리스틱 — 지금보다 길어지지 않고 모든 곳을 한 번씩 들른다`, () => {
    // 일직선 위 12곳을 뒤섞어 둔다 → 정답은 동쪽으로 차례대로
    const lngs = [3, 11, 1, 7, 12, 5, 9, 2, 10, 4, 8, 6];
    const stops = lngs.map((k, i) => stopAt(`L${k}`, (i + 1) * 1024, 127 + k / 100));
    const r = optimizeOrder(stops, BASE);
    expect(r.exact).toBe(false);
    expect(r.changed).toBe(true);
    expect(r.afterM).toBeLessThanOrEqual(r.beforeM);
    expect(new Set(ids(r.stops))).toEqual(new Set(ids(stops)));
    expect(ids(r.stops)).toEqual(lngs.slice().sort((a, b) => a - b).map((k) => `L${k}`));
  });
});

describe("formatSaving", () => {
  it("km 반올림이 같아도 줄어든 양을 따로 알려 준다", () => {
    // 1,234m → 1,190m 은 둘 다 "1.2km" — 줄어든 44m 를 적는다
    expect(formatSaving(1234, 1190)).toBe("40m 줄었어요");
  });

  it("10m 미만은 0m 로 보이지 않게 '10m 미만'", () => {
    expect(formatSaving(1000, 996)).toBe("10m 미만 줄었어요");
  });

  it("줄지 않았거나 늘었으면 문구가 없다", () => {
    expect(formatSaving(1000, 1000)).toBeNull();
    expect(formatSaving(1000, 1200)).toBeNull();
  });

  it("1km 넘게 줄면 km", () => {
    expect(formatSaving(2500, 1300)).toBe("1.2km 줄었어요");
  });
});
