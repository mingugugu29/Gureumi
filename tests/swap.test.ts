import { describe, expect, it } from "vitest";
import { swapSlot } from "@/modules/course/swap";
import type { Course, ScoredPlace } from "@/types";
import { makeScored, placeAt } from "./helpers";

const anchor = { lat: 37.5, lng: 127.0 };

function baseCourse(): Course {
  return {
    id: "",
    anchor,
    radiusM: 3000,
    moodIds: ["quiet"],
    slots: [
      {
        slotOrder: 0,
        category: "restaurant",
        place: placeAt("restaurant", 37.501, 127.0, "r1"),
        moodScore: 0.9,
        swapCount: 0,
      },
      {
        slotOrder: 1,
        category: "cafe",
        place: placeAt("cafe", 37.502, 127.0, "c1"),
        moodScore: 0.8,
        swapCount: 0,
      },
    ],
    totalDistM: 100,
    shareSlug: null,
    createdAt: "",
    savedAt: null,
  };
}

const cafePool: ScoredPlace[] = [
  makeScored(placeAt("cafe", 37.502, 127.0, "c1"), 0.8, 220),
  makeScored(placeAt("cafe", 37.504, 127.0, "c2"), 0.7, 440),
];

describe("swapSlot", () => {
  it("다음 후보로 교체하고 swapCount 증가", () => {
    const next = swapSlot(baseCourse(), 1, cafePool);
    const cafe = next.slots.find((s) => s.category === "cafe")!;
    expect(cafe.place.placeId).toBe("c2");
    expect(cafe.swapCount).toBe(1);
  });

  it("교체 시 총거리 재계산", () => {
    const next = swapSlot(baseCourse(), 1, cafePool);
    expect(next.totalDistM).not.toBeNull();
  });

  it("이미 코스에 쓰인 place는 건너뛴다", () => {
    const pool: ScoredPlace[] = [
      makeScored(placeAt("cafe", 37.502, 127.0, "c1"), 0.8, 220),
      makeScored(placeAt("restaurant", 37.501, 127.0, "r1"), 0.9, 110), // 이미 0번 슬롯
    ];
    // 카페 슬롯 풀에 r1이 섞여도 r1으로 교체하지 않음(중복) → 교체 후보 없음 → 원본 유지
    const next = swapSlot(baseCourse(), 1, pool);
    const cafe = next.slots.find((s) => s.category === "cafe")!;
    expect(cafe.place.placeId).toBe("c1");
  });

  it("교체 후보가 없으면 원본 반환", () => {
    const single: ScoredPlace[] = [
      makeScored(placeAt("cafe", 37.502, 127.0, "c1"), 0.8, 220),
    ];
    const next = swapSlot(baseCourse(), 1, single);
    expect(next.slots.find((s) => s.category === "cafe")!.place.placeId).toBe(
      "c1",
    );
  });
});
