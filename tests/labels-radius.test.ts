import { describe, expect, it } from "vitest";
import { moodLabel, toConfidenceBand } from "@/modules/mood/labels";
import { kmToRadiusM, MAX_RADIUS_M, MIN_RADIUS_M } from "@/modules/location/radius";

describe("toConfidenceBand", () => {
  it("임계값 0.66/0.33 경계", () => {
    expect(toConfidenceBand(0.7)).toBe("high");
    expect(toConfidenceBand(0.66)).toBe("high");
    expect(toConfidenceBand(0.5)).toBe("mid");
    expect(toConfidenceBand(0.33)).toBe("mid");
    expect(toConfidenceBand(0.1)).toBe("low");
  });
});

describe("moodLabel", () => {
  it("근사치 문구를 생성한다(단정 X)", () => {
    expect(moodLabel("quiet", "high")).toBe("조용할 가능성 높음");
    expect(moodLabel("value", "mid")).toBe("가성비가 좋을 가능성 있음");
  });
});

describe("kmToRadiusM", () => {
  it("1~5km 범위로 클램프", () => {
    expect(kmToRadiusM(0.2)).toBe(MIN_RADIUS_M);
    expect(kmToRadiusM(10)).toBe(MAX_RADIUS_M);
    expect(kmToRadiusM(2)).toBe(2000);
  });
});
