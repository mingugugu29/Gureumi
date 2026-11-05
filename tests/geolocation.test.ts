import { describe, expect, it } from "vitest";
import {
  canRetry,
  geoStatusText,
  isFarFromTrip,
  statusFromErrorCode,
  type GeoStatus,
} from "@/modules/map/geolocation";

const ALL: GeoStatus[] = [
  "idle",
  "asking",
  "watching",
  "denied",
  "error",
  "unsupported",
];

describe("내 위치 — 오류 코드 해석", () => {
  it("PERMISSION_DENIED(1)만 denied 다", () => {
    expect(statusFromErrorCode(1)).toBe("denied");
  });

  it("나머지 코드는 전부 error 로 묶는다 — 사용자가 할 수 있는 일이 같다(다시 누르기)", () => {
    expect(statusFromErrorCode(2)).toBe("error"); // POSITION_UNAVAILABLE
    expect(statusFromErrorCode(3)).toBe("error"); // TIMEOUT
    expect(statusFromErrorCode(99)).toBe("error"); // 모르는 코드
  });
});

describe("내 위치 — 문구", () => {
  it("잘 되고 있는 상태에서는 아무 말도 하지 않는다", () => {
    expect(geoStatusText("idle")).toBeNull();
    expect(geoStatusText("asking")).toBeNull();
    expect(geoStatusText("watching")).toBeNull();
  });

  it("막힌 상태에는 반드시 말이 있다 — 조용히 안 되는 화면이 가장 나쁘다", () => {
    for (const s of ["denied", "error", "unsupported"] as GeoStatus[]) {
      expect(geoStatusText(s)).toBeTruthy();
    }
  });

  it("거부 문구는 **어디서 되돌리는지**를 알려 준다 (버튼만 다시 눌러선 안 열린다)", () => {
    expect(geoStatusText("denied")).toContain("자물쇠");
  });

  it("모든 상태에 분기가 있다 — 새 상태를 추가하고 문구를 빠뜨리면 여기서 걸린다", () => {
    for (const s of ALL) {
      expect(() => geoStatusText(s)).not.toThrow();
    }
  });
});

describe("내 위치 — 다시 시도", () => {
  it("거부는 다시 눌러도 소용없다(브라우저가 막는다) → 버튼을 열어 주지 않는다", () => {
    expect(canRetry("denied")).toBe(false);
    expect(canRetry("unsupported")).toBe(false);
  });

  it("아직 안 물었거나 실패한 경우에만 다시 누를 수 있다", () => {
    expect(canRetry("idle")).toBe(true);
    expect(canRetry("error")).toBe(true);
  });

  it("이미 받고 있는 중에는 '다시 시도'가 아니다", () => {
    expect(canRetry("asking")).toBe(false);
    expect(canRetry("watching")).toBe(false);
  });
});

describe("내 위치 — 여행지에서 먼가", () => {
  it("기본 80km 를 넘으면 멀다", () => {
    expect(isFarFromTrip(80_001)).toBe(true);
    expect(isFarFromTrip(79_999)).toBe(false);
  });

  it("경계값(정확히 80km)은 멀지 않다 — 넘어야 먼 것이다", () => {
    expect(isFarFromTrip(80_000)).toBe(false);
  });

  it("거리를 모르면 멀다고 단정하지 않는다", () => {
    expect(isFarFromTrip(null)).toBe(false);
    expect(isFarFromTrip(Number.NaN)).toBe(false);
  });

  it("기준을 바꿔 부를 수 있다", () => {
    expect(isFarFromTrip(15_000, 10)).toBe(true);
    expect(isFarFromTrip(15_000, 20)).toBe(false);
  });
});
