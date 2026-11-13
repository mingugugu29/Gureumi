import { describe, expect, it } from "vitest";
import {
  EMPTY_BAG,
  STAMP_SOUVENIR,
  collectedCount,
  isTravelling,
  parseBag,
  souvenirById,
  souvenirCount,
  souvenirFor,
  souvenirTripKey,
  souvenirUnlocked,
  withSouvenir,
} from "@/modules/companion/souvenir";

describe("souvenirFor", () => {
  it("finds the region from the trip base", () => {
    expect(souvenirFor({ lat: 35.8150, lng: 127.1530 }).id).toBe("jeonju"); // 한옥마을
    expect(souvenirFor({ lat: 35.1587, lng: 129.1604 }).id).toBe("busan"); // 해운대
    expect(souvenirFor({ lat: 33.2541, lng: 126.5601 }).id).toBe("jeju"); // 서귀포
    expect(souvenirFor({ lat: 37.4738, lng: 126.6216 }).id).toBe("incheon"); // 차이나타운 — 서울과 겹쳐도 가까운 쪽
  });
  it("gives the stamp instead of inventing a region", () => {
    expect(souvenirFor({ lat: 35.0, lng: 135.7 })).toBe(STAMP_SOUVENIR); // 교토
  });
});

describe("timing", () => {
  it("unlocks from the first day and floats only while travelling", () => {
    expect(souvenirUnlocked(1)).toBe(false);
    expect(souvenirUnlocked(0)).toBe(true);
    expect(souvenirUnlocked(null)).toBe(false);
    expect(isTravelling(0, -1)).toBe(true);
    expect(isTravelling(-3, 0)).toBe(true);
    expect(isTravelling(-5, 2)).toBe(false);
  });
});

describe("bag", () => {
  it("counts each trip once and the same region again as ×2", () => {
    let bag = withSouvenir(EMPTY_BAG, "busan", "trip-a");
    expect(withSouvenir(bag, "busan", "trip-a")).toBe(bag);
    bag = withSouvenir(bag, "busan", "trip-b");
    expect(souvenirCount(bag, "busan")).toBe(2);
  });

  it("counts distinct specialties for the collection book", () => {
    let bag = withSouvenir(EMPTY_BAG, "jeju", "t1");
    bag = withSouvenir(bag, "jeju", "t2"); // 같은 지역 ×2 는 1가지
    bag = withSouvenir(bag, "busan", "t3");
    expect(collectedCount(bag)).toBe(2);
  });

  it("parses defensively", () => {
    expect(parseBag("{bad")).toEqual(EMPTY_BAG);
    // 예전 가방의 worn(착용) 칸은 무시한다
    expect(parseBag(JSON.stringify({ items: { busan: ["a", "a", 3], nowhere: ["x"] }, worn: "ribbon" }))).toEqual({ items: { busan: ["a"] } });
  });

  it("every specialty is something Gurumi can eat as a snack", () => {
    expect(souvenirById("seoul")?.emoji).toBe("🥞");
    expect(STAMP_SOUVENIR.emoji).toBe("🍙");
  });

  it("keeps long draft keys short and stable", () => {
    const long = JSON.stringify({ title: "x".repeat(400) });
    expect(souvenirTripKey(long)).toBe(souvenirTripKey(long));
    expect(souvenirTripKey(long).length).toBeLessThanOrEqual(40);
    expect(souvenirTripKey("abc")).toBe("abc");
    expect(souvenirTripKey(long + "1")).not.toBe(souvenirTripKey(long));
  });
});

describe("no headwear (2026-11-13)", () => {
  it("keeps the star on Gurumi's head", async () => {
    const { slimeSvgMarkup } = await import("@/modules/companion/slime");
    expect(slimeSvgMarkup({})).toContain("M32 2.5l1.7");
  });

  it("names the catch-all slot clearly", () => {
    expect(STAMP_SOUVENIR.region).toBe("그 외 지역");
  });
});

describe("mockTripStartingOn", () => {
  it("moves the sample trip to start on the given day", async () => {
    const { mockTripStartingOn, mockTrip } = await import("@/modules/trip/mock");
    const t = mockTripStartingOn("2026-12-31");
    expect(t.startDate).toBe("2026-12-31");
    expect(t.endDate).toBe("2027-01-01");
    expect(t.days.map((d) => d.date)).toEqual(["2026-12-31", "2027-01-01"]);
    expect(mockTrip().startDate).toBe("2026-11-07"); // 원본은 그대로
  });
});
