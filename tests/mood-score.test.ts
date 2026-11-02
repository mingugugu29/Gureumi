import { describe, expect, it } from "vitest";
import {
  aggregateMoodScore,
  moodPenalty,
  scorePlace,
} from "@/modules/mood/score";
import { DEFAULT_MOOD_RULES } from "@/modules/mood/rules";
import { makePlace } from "./helpers";

describe("scorePlace", () => {
  it("library는 'quiet' 무드 점수가 높다", () => {
    const place = makePlace({
      category: "activity",
      primaryType: "library",
      types: ["library"],
    });
    const [score] = scorePlace(place, ["quiet"], DEFAULT_MOOD_RULES);
    expect(score.moodId).toBe("quiet");
    expect(score.score).toBeGreaterThan(0.6);
    expect(score.confidence).toBe("high");
  });

  it("bar는 'quiet' 무드 점수가 0(음수 클램프)", () => {
    const place = makePlace({
      category: "activity",
      primaryType: "bar",
      types: ["bar"],
    });
    const [score] = scorePlace(place, ["quiet"], DEFAULT_MOOD_RULES);
    expect(score.score).toBe(0);
    expect(score.confidence).toBe("low");
  });

  it("rating_band 신호: 평점 4.5면 'aesthetic' rating>=4.3 매칭", () => {
    const place = makePlace({
      category: "cafe",
      primaryType: "cafe",
      types: ["cafe"],
      rating: 4.5,
    });
    const [score] = scorePlace(place, ["aesthetic"], DEFAULT_MOOD_RULES);
    expect(score.score).toBeGreaterThan(0);
  });

  it("가성비: 저가(priceLevel<=1) + 고평점이면 점수 상승", () => {
    const cheap = makePlace({
      category: "restaurant",
      priceLevel: 1,
      rating: 4.5,
    });
    const pricey = makePlace({
      category: "restaurant",
      priceLevel: 4,
      rating: 4.5,
    });
    const [cheapScore] = scorePlace(cheap, ["value"], DEFAULT_MOOD_RULES);
    const [priceyScore] = scorePlace(pricey, ["value"], DEFAULT_MOOD_RULES);
    expect(cheapScore.score).toBeGreaterThan(priceyScore.score);
  });

  it("점수는 0~1 범위로 클램프된다", () => {
    const place = makePlace({ primaryType: "library", types: ["library"] });
    for (const s of scorePlace(place, ["quiet", "study"], DEFAULT_MOOD_RULES)) {
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(1);
    }
  });
});

describe("moodPenalty (음신호 차별화)", () => {
  it("bar는 'quiet'에 대해 양(+)의 페널티", () => {
    const bar = makePlace({
      category: "activity",
      primaryType: "bar",
      types: ["bar"],
    });
    expect(moodPenalty(bar, ["quiet"], DEFAULT_MOOD_RULES)).toBeGreaterThan(0);
  });

  it("library(양신호)는 페널티 0", () => {
    const lib = makePlace({ primaryType: "library", types: ["library"] });
    expect(moodPenalty(lib, ["quiet"], DEFAULT_MOOD_RULES)).toBe(0);
  });

  it("신호 없는 중립 장소도 페널티 0", () => {
    const neutral = makePlace({
      category: "activity",
      primaryType: "store",
      types: ["store"],
    });
    expect(moodPenalty(neutral, ["quiet"], DEFAULT_MOOD_RULES)).toBe(0);
  });

  it("빈 무드는 0", () => {
    const p = makePlace({});
    expect(moodPenalty(p, [], DEFAULT_MOOD_RULES)).toBe(0);
  });
});

describe("aggregateMoodScore", () => {
  it("빈 배열은 0", () => {
    expect(aggregateMoodScore([])).toBe(0);
  });
  it("평균을 반환", () => {
    const scores = [
      { moodId: "quiet" as const, score: 0.4, confidence: "mid" as const, label: "" },
      { moodId: "study" as const, score: 0.8, confidence: "high" as const, label: "" },
    ];
    expect(aggregateMoodScore(scores)).toBeCloseTo(0.6);
  });
});
