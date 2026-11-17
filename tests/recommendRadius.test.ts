// 추천 반경 고르기(2026-11-17) — 뚜벅이/자차 반경 목록, 수단 전환, 반경에 비례한 거리 감점.
import { describe, expect, it } from "vitest";
import {
  BASE_RADIUS_M,
  DEFAULT_RADIUS,
  formatRadius,
  qualityScore,
  RADIUS_OPTIONS,
  radiusForMode,
  rankCandidates,
  sampleCandidates,
} from "@/modules/trip/recommend";
import { haversineM } from "@/modules/geo/distance";
import type { LatLng } from "@/types";
import { makePlace } from "./helpers";

const C: LatLng = { lat: 37.5, lng: 127.0 };
const none = { placeIds: new Set<string>(), names: new Set<string>() };

describe("반경 목록", () => {
  it("기본값은 그 수단 목록 안에 있다", () => {
    expect(RADIUS_OPTIONS.walk).toContain(DEFAULT_RADIUS.walk);
    expect(RADIUS_OPTIONS.drive).toContain(DEFAULT_RADIUS.drive);
  });
  it("수단을 바꾸면 목록에 없는 반경은 그 수단 기본값으로", () => {
    expect(radiusForMode("drive", 1000)).toBe(5000);
    expect(radiusForMode("walk", 10000)).toBe(1000);
    expect(radiusForMode("walk", 2000)).toBe(2000);
  });
  it("표시: m / km", () => {
    expect(formatRadius(500)).toBe("500m");
    expect(formatRadius(1000)).toBe("1km");
    expect(formatRadius(2500)).toBe("2.5km");
    expect(formatRadius(20000)).toBe("20km");
  });
});

describe("반경에 비례한 거리 감점", () => {
  // 가까운 보통 집(평점 4.0) vs 8km 떨어진 좋은 집(평점 4.8)
  const near = makePlace({ placeId: "NEAR", location: { lat: 37.5, lng: 127.005 }, rating: 4.0, userRatingCount: 500 });
  const far = makePlace({ placeId: "FAR", location: { lat: 37.5, lng: 127.09 }, rating: 4.8, userRatingCount: 500 });

  it("기본 반경(2km)에서는 예전 점수와 같다", () => {
    const km = haversineM(C, far.location) / 1000;
    const old = 4.8 * Math.log10(510) - km * 0.4;
    expect(qualityScore(far, C, BASE_RADIUS_M)).toBeCloseTo(old, 6);
    expect(qualityScore(far, C)).toBeCloseTo(old, 6);
  });
  it("좁은 반경에서는 가까운 곳이, 20km 에서는 평점 좋은 먼 곳이 앞선다", () => {
    expect(rankCandidates([far, near], C, none, 2000).map((p) => p.placeId)[0]).toBe("NEAR");
    expect(rankCandidates([near, far], C, none, 20000).map((p) => p.placeId)[0]).toBe("FAR");
  });
});

describe("샘플 후보도 반경 안에", () => {
  it.each([500, 1000, 5000, 20000])("반경 %im", (r) => {
    const all = Object.values(sampleCandidates(C, r)).flat();
    for (const p of all) expect(haversineM(C, p.location)).toBeLessThanOrEqual(r);
  });
});
