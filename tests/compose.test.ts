import { describe, expect, it } from "vitest";
import { composeCourse } from "@/modules/course/compose";
import type { CourseCategory, ScoredPlace } from "@/types";
import { makeScored, placeAt } from "./helpers";

const anchor = { lat: 37.5, lng: 127.0 };

function ranked(): Record<CourseCategory, ScoredPlace[]> {
  return {
    restaurant: [
      makeScored(placeAt("restaurant", 37.501, 127.0, "r1"), 0.9, 110),
      makeScored(placeAt("restaurant", 37.51, 127.0, "r2"), 0.7, 1100),
    ],
    cafe: [
      makeScored(placeAt("cafe", 37.502, 127.0, "c1"), 0.8, 220),
      makeScored(placeAt("cafe", 37.52, 127.0, "c2"), 0.6, 2200),
    ],
    activity: [
      makeScored(placeAt("activity", 37.503, 127.0, "a1"), 0.85, 330),
    ],
  };
}

describe("composeCourse", () => {
  it("맛집→카페→놀거리 3슬롯을 순서 고정으로 생성", () => {
    const { course, emptyCategories } = composeCourse({
      anchor,
      radiusM: 3000,
      moodIds: ["quiet"],
      rankedByCategory: ranked(),
    });
    expect(emptyCategories).toHaveLength(0);
    expect(course.slots.map((s) => s.category)).toEqual([
      "restaurant",
      "cafe",
      "activity",
    ]);
    expect(course.slots.map((s) => s.slotOrder)).toEqual([0, 1, 2]);
  });

  it("place_id 중복 없이 선정", () => {
    const { course } = composeCourse({
      anchor,
      radiusM: 3000,
      moodIds: ["quiet"],
      rankedByCategory: ranked(),
    });
    const ids = course.slots.map((s) => s.place.placeId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("총 이동거리를 계산한다", () => {
    const { course } = composeCourse({
      anchor,
      radiusM: 3000,
      moodIds: ["quiet"],
      rankedByCategory: ranked(),
    });
    expect(course.totalDistM).not.toBeNull();
    expect(course.totalDistM!).toBeGreaterThan(0);
  });

  it("후보 0건 카테고리는 emptyCategories로 표시", () => {
    const r = ranked();
    r.activity = [];
    const { course, emptyCategories } = composeCourse({
      anchor,
      radiusM: 3000,
      moodIds: ["quiet"],
      rankedByCategory: r,
    });
    expect(emptyCategories).toContain("activity");
    expect(course.slots).toHaveLength(2);
  });
});
