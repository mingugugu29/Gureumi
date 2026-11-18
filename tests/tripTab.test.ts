import { describe, expect, it } from "vitest";
import { DEFAULT_TRIP_TAB, parseTripTab, searchWithTab, TRIP_TABS } from "@/modules/trip/tripTab";

describe("parseTripTab", () => {
  it("아는 탭은 그대로", () => {
    for (const t of TRIP_TABS) expect(parseTripTab(t.id)).toBe(t.id);
  });

  it("탭은 일정·일행·커뮤니티 3개 (기록은 일행 안, 2026-11-18)", () => {
    expect(TRIP_TABS.map((t) => t.id)).toEqual(["plan", "party", "community"]);
  });

  it("없어진 기록 탭 링크(?tab=journal)는 일행으로 — 기록은 일행 안에 있다", () => {
    expect(parseTripTab("journal")).toBe("party");
  });

  it("없어진 지도 탭 링크(?tab=map)는 일정으로 — 지도는 일정 안에 있다", () => {
    expect(parseTripTab("map")).toBe("plan");
  });

  it("없거나 모르는 값은 일정", () => {
    expect(DEFAULT_TRIP_TAB).toBe("plan");
    expect(parseTripTab(undefined)).toBe("plan");
    expect(parseTripTab("")).toBe("plan");
    expect(parseTripTab("settings")).toBe("plan");
    expect(parseTripTab(3)).toBe("plan");
  });

  it("같은 이름이 여럿이면 첫 값", () => {
    expect(parseTripTab(["community", "party"])).toBe("community");
  });
});

describe("searchWithTab", () => {
  it("다른 쿼리(as·sky)는 지킨다", () => {
    expect(searchWithTab("?as=viewer&sky=rain", "community")).toBe("?as=viewer&sky=rain&tab=community");
  });

  it("이미 있는 tab 은 바꾼다", () => {
    expect(searchWithTab("?tab=community&as=owner", "party")).toBe("?tab=party&as=owner");
  });

  it("기본 탭이면 tab 을 뺀다", () => {
    expect(searchWithTab("?as=owner&tab=party", "plan")).toBe("?as=owner");
    expect(searchWithTab("?tab=party", "plan")).toBe("");
  });

  it("물음표 없는 입력도 받는다", () => {
    expect(searchWithTab("", "party")).toBe("?tab=party");
    expect(searchWithTab("as=editor", "party")).toBe("?as=editor&tab=party");
  });
});
