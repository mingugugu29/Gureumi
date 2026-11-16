import { describe, expect, it } from "vitest";
import {
  DEFAULT_TRAVEL_MODE,
  estimateMinutes,
  formatDistance,
  formatDuration,
  TRAVEL_MODES,
  travelModeSpec,
} from "@/modules/trip/travel";

describe("travelModeSpec", () => {
  it("두 수단을 알고 있다", () => {
    expect(TRAVEL_MODES.map((m) => m.id)).toEqual(["walk", "drive"]);
    expect(travelModeSpec("walk").googleMode).toBe("WALK");
    expect(travelModeSpec("drive").googleMode).toBe("DRIVE");
  });

  it("기본은 도보", () => {
    expect(DEFAULT_TRAVEL_MODE).toBe("walk");
  });

  it("모르는 수단이면 던진다", () => {
    // @ts-expect-error — 런타임 방어를 확인한다
    expect(() => travelModeSpec("bike")).toThrow();
  });
});

describe("estimateMinutes", () => {
  it("거리가 0이면 0분", () => {
    expect(estimateMinutes(0, "walk")).toBe(0);
    expect(estimateMinutes(0, "drive")).toBe(0);
  });

  it("아주 가까워도 1분은 준다", () => {
    expect(estimateMinutes(10, "walk")).toBe(1);
    expect(estimateMinutes(10, "drive")).toBe(1);
  });

  it("1km 도보는 15~18분 사이", () => {
    const m = estimateMinutes(1000, "walk");
    expect(m).toBeGreaterThanOrEqual(15);
    expect(m).toBeLessThanOrEqual(18);
  });

  it("같은 거리라면 차가 도보보다 빠르다", () => {
    expect(estimateMinutes(3000, "drive")).toBeLessThan(
      estimateMinutes(3000, "walk"),
    );
  });

  it("거리가 늘면 시간도 늘어난다(단조증가)", () => {
    expect(estimateMinutes(2000, "walk")).toBeGreaterThan(
      estimateMinutes(1000, "walk"),
    );
  });
});

describe("formatDistance", () => {
  it("1km 미만은 10m 단위 m 표기", () => {
    expect(formatDistance(847)).toBe("850m");
    expect(formatDistance(0)).toBe("0m");
  });

  it("1km 이상은 소수 한 자리 km", () => {
    expect(formatDistance(1000)).toBe("1.0km");
    expect(formatDistance(3240)).toBe("3.2km");
  });

  it("반올림하면 1000m 가 되는 경계는 km 로", () => {
    expect(formatDistance(994)).toBe("990m");
    expect(formatDistance(995)).toBe("1.0km");
  });
});

describe("formatDuration", () => {
  it("1분 미만은 '1분 이내'", () => {
    expect(formatDuration(0)).toBe("1분 이내");
  });

  it("60분 미만은 분", () => {
    expect(formatDuration(12)).toBe("12분");
  });

  it("60분 이상은 시간+분", () => {
    expect(formatDuration(60)).toBe("1시간");
    expect(formatDuration(65)).toBe("1시간 5분");
    expect(formatDuration(130)).toBe("2시간 10분");
  });
});
