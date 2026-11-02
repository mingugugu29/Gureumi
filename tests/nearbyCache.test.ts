import { describe, expect, it } from "vitest";
import { nearbyCacheKey } from "@/lib/nearbyCache";

describe("nearbyCacheKey (공간 버킷)", () => {
  const center = { lat: 37.5447, lng: 127.0557 }; // 성수

  it("근접 좌표(≈100m 격자 내)는 같은 키 → 캐시 히트", () => {
    // 소수 4자리 차이(≈10m)는 3자리 반올림에서 동일 버킷
    const a = nearbyCacheKey({ lat: 37.5447, lng: 127.0557 }, 800, "cafe");
    const b = nearbyCacheKey({ lat: 37.54471, lng: 127.05569 }, 800, "cafe");
    expect(a).toBe(b);
  });

  it("멀리 떨어진 좌표는 다른 키 → 캐시 미스", () => {
    const a = nearbyCacheKey(center, 800, "cafe");
    const b = nearbyCacheKey({ lat: 37.56, lng: 126.97 }, 800, "cafe"); // 시청 인근
    expect(a).not.toBe(b);
  });

  it("카테고리가 다르면 다른 키", () => {
    expect(nearbyCacheKey(center, 800, "cafe")).not.toBe(
      nearbyCacheKey(center, 800, "restaurant"),
    );
  });

  it("반경은 100m 버킷으로 정규화된다", () => {
    // 780·820 → 모두 800 버킷
    expect(nearbyCacheKey(center, 780, "cafe")).toBe(
      nearbyCacheKey(center, 820, "cafe"),
    );
    // 800 vs 900 → 다른 버킷
    expect(nearbyCacheKey(center, 800, "cafe")).not.toBe(
      nearbyCacheKey(center, 900, "cafe"),
    );
  });
});
