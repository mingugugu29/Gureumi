import { describe, expect, it } from "vitest";
import { proximity, rankCandidates, scoreOf } from "@/modules/recommendation/ranking";
import { makePlace } from "./helpers";

describe("proximity", () => {
  it("거리 0이면 1", () => {
    expect(proximity(0)).toBe(1);
  });
  it("멀수록 작아진다", () => {
    expect(proximity(500)).toBeGreaterThan(proximity(2000));
  });
});

describe("scoreOf", () => {
  it("무드 점수가 높을수록 종합 점수 상승", () => {
    const place = makePlace({ rating: 4 });
    const low = scoreOf({ place, moodScore: 0.1, distanceM: 100 });
    const high = scoreOf({ place, moodScore: 0.9, distanceM: 100 });
    expect(high).toBeGreaterThan(low);
  });
  it("가까울수록 종합 점수 상승", () => {
    const place = makePlace({ rating: 4 });
    const near = scoreOf({ place, moodScore: 0.5, distanceM: 100 });
    const far = scoreOf({ place, moodScore: 0.5, distanceM: 5000 });
    expect(near).toBeGreaterThan(far);
  });

  it("음신호 페널티는 종합 점수를 끌어내린다", () => {
    const place = makePlace({ rating: 4 });
    const base = { place, moodScore: 0, distanceM: 100 };
    const neutral = scoreOf(base);
    const penalized = scoreOf({ ...base, moodPenalty: 1 });
    expect(penalized).toBeLessThan(neutral);
  });
});

describe("rankCandidates", () => {
  it("종합 점수 내림차순 정렬", () => {
    const a = makePlace({ rating: 5 });
    const b = makePlace({ rating: 3 });
    const ranked = rankCandidates([
      { place: b, moodScore: 0.2, distanceM: 3000 },
      { place: a, moodScore: 0.9, distanceM: 100 },
    ]);
    expect(ranked[0].place.placeId).toBe(a.placeId);
    expect(ranked[0].score).toBeGreaterThanOrEqual(ranked[1].score);
  });
});
