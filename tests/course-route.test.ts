import { describe, expect, it } from "vitest";
import { estimateWalkMinutes, haversineM } from "@/modules/course/route";

describe("haversineM", () => {
  it("같은 지점은 0", () => {
    expect(haversineM({ lat: 37.5, lng: 127 }, { lat: 37.5, lng: 127 })).toBe(0);
  });

  it("위도 1도 차이는 약 111km", () => {
    const d = haversineM({ lat: 37, lng: 127 }, { lat: 38, lng: 127 });
    expect(d).toBeGreaterThan(110_000);
    expect(d).toBeLessThan(112_000);
  });

  it("대칭성", () => {
    const a = { lat: 37.5, lng: 126.9 };
    const b = { lat: 37.6, lng: 127.1 };
    expect(haversineM(a, b)).toBeCloseTo(haversineM(b, a), 3);
  });
});

describe("estimateWalkMinutes", () => {
  it("0m는 0분", () => {
    expect(estimateWalkMinutes(0)).toBe(0);
  });
  it("거리가 멀수록 시간 증가", () => {
    expect(estimateWalkMinutes(2000)).toBeGreaterThan(estimateWalkMinutes(500));
  });
});
