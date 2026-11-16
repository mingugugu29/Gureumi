import { describe, expect, it } from "vitest";
import { filterRoutes, routeRegions, SAMPLE_ROUTES } from "@/modules/community/sampleRoutes";

describe("community sample routes", () => {
  it("예시 글은 Day 수와 루트 길이가 맞는다", () => {
    for (const r of SAMPLE_ROUTES) {
      expect(r.route).toHaveLength(r.days);
      expect(r.route.every((d) => d.length > 0)).toBe(true);
    }
  });

  it("기본은 최신순", () => {
    const out = filterRoutes(SAMPLE_ROUTES, {});
    const dates = out.map((r) => r.postedAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("인기순은 좋아요 + 저장×2", () => {
    const [top] = filterRoutes(SAMPLE_ROUTES, { sort: "popular" });
    expect(top.id).toBe("sample-jeju");
  });

  it("검색은 장소 이름까지 본다", () => {
    expect(filterRoutes(SAMPLE_ROUTES, { query: "첨성대" }).map((r) => r.id)).toEqual(["sample-gyeongju"]);
    expect(filterRoutes(SAMPLE_ROUTES, { query: "  전주 " })[0].id).toBe("sample-jeonju");
  });

  it("지역·테마로 거른다", () => {
    expect(filterRoutes(SAMPLE_ROUTES, { region: "부산" }).map((r) => r.id)).toEqual(["sample-busan"]);
    const sea = filterRoutes(SAMPLE_ROUTES, { theme: "바다" });
    expect(sea.every((r) => r.themes.includes("바다"))).toBe(true);
    expect(sea.map((r) => r.id).sort()).toEqual(["sample-busan", "sample-gangneung", "sample-jeju"]);
  });

  it("없으면 빈 배열", () => {
    expect(filterRoutes(SAMPLE_ROUTES, { query: "없는장소xyz" })).toEqual([]);
  });

  it("지역 목록은 중복 없이", () => {
    const regions = routeRegions(SAMPLE_ROUTES);
    expect(new Set(regions).size).toBe(regions.length);
    expect(regions).toContain("제주");
  });
});
