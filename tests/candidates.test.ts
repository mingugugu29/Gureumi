import { describe, expect, it } from "vitest";
import {
  DEFAULT_CANDIDATE_LIMIT,
  pickCandidates,
} from "@/modules/trip/candidates";
import type { CourseCategory, ScoredPlace } from "@/types";
import { makeScored, placeAt } from "./helpers";

function ranked(): Record<CourseCategory, ScoredPlace[]> {
  return {
    restaurant: [
      makeScored(placeAt("restaurant", 37.501, 127.0, "r1"), 0.9),
      makeScored(placeAt("restaurant", 37.502, 127.0, "r2"), 0.8),
    ],
    cafe: [makeScored(placeAt("cafe", 37.503, 127.0, "c1"), 0.7)],
    activity: [],
  };
}

describe("pickCandidates", () => {
  it("코스를 완성하지 않고 카테고리별 후보를 그대로 돌려준다", () => {
    const { byCategory } = pickCandidates({ rankedByCategory: ranked() });
    expect(byCategory.restaurant.map((c) => c.place.placeId)).toEqual(["r1", "r2"]);
    expect(byCategory.cafe.map((c) => c.place.placeId)).toEqual(["c1"]);
  });

  it("후보가 없는 카테고리를 알려준다", () => {
    const { emptyCategories } = pickCandidates({ rankedByCategory: ranked() });
    expect(emptyCategories).toEqual(["activity"]);
  });

  it("이미 담긴 장소는 빼고 보여준다", () => {
    const { byCategory } = pickCandidates({
      rankedByCategory: ranked(),
      excludePlaceIds: ["r1"],
    });
    expect(byCategory.restaurant.map((c) => c.place.placeId)).toEqual(["r2"]);
  });

  it("담긴 장소를 빼서 비게 되면 빈 카테고리로 잡는다", () => {
    const { emptyCategories } = pickCandidates({
      rankedByCategory: ranked(),
      excludePlaceIds: ["c1"],
    });
    expect(emptyCategories).toContain("cafe");
  });

  it("카테고리당 개수를 제한한다", () => {
    const { byCategory } = pickCandidates({
      rankedByCategory: ranked(),
      limitPerCategory: 1,
    });
    expect(byCategory.restaurant).toHaveLength(1);
  });

  it("같은 장소가 두 카테고리에 겹쳐 나오면 한 번만 보여준다", () => {
    const dup = makeScored(placeAt("cafe", 37.5, 127.0, "same"), 0.9);
    const { byCategory } = pickCandidates({
      rankedByCategory: {
        restaurant: [dup],
        cafe: [dup],
        activity: [],
      },
    });
    expect(byCategory.restaurant).toHaveLength(1);
    expect(byCategory.cafe).toHaveLength(0);
  });

  it("기본 개수 제한은 6개", () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      makeScored(placeAt("restaurant", 37.5, 127.0, `r${i}`), 1 - i / 10),
    );
    const { byCategory } = pickCandidates({
      rankedByCategory: { restaurant: many, cafe: [], activity: [] },
    });
    expect(byCategory.restaurant).toHaveLength(DEFAULT_CANDIDATE_LIMIT);
  });
});
