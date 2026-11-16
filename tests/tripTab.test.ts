import { describe, expect, it } from "vitest";
import { DEFAULT_TRIP_TAB, parseTripTab, searchWithTab, TRIP_TABS } from "@/modules/trip/tripTab";

describe("parseTripTab", () => {
  it("아는 탭은 그대로", () => {
    for (const t of TRIP_TABS) expect(parseTripTab(t.id)).toBe(t.id);
  });

  it("없거나 모르는 값은 일정", () => {
    expect(DEFAULT_TRIP_TAB).toBe("plan");
    expect(parseTripTab(undefined)).toBe("plan");
    expect(parseTripTab("")).toBe("plan");
    expect(parseTripTab("settings")).toBe("plan");
    expect(parseTripTab(3)).toBe("plan");
  });

  it("같은 이름이 여럿이면 첫 값", () => {
    expect(parseTripTab(["map", "party"])).toBe("map");
  });
});

describe("searchWithTab", () => {
  it("다른 쿼리(as·sky)는 지킨다", () => {
    expect(searchWithTab("?as=viewer&sky=rain", "map")).toBe("?as=viewer&sky=rain&tab=map");
  });

  it("이미 있는 tab 은 바꾼다", () => {
    expect(searchWithTab("?tab=map&as=owner", "journal")).toBe("?tab=journal&as=owner");
  });

  it("기본 탭이면 tab 을 뺀다", () => {
    expect(searchWithTab("?as=owner&tab=map", "plan")).toBe("?as=owner");
    expect(searchWithTab("?tab=map", "plan")).toBe("");
  });

  it("물음표 없는 입력도 받는다", () => {
    expect(searchWithTab("", "party")).toBe("?tab=party");
    expect(searchWithTab("as=editor", "party")).toBe("?as=editor&tab=party");
  });
});
