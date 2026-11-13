import { describe, expect, it } from "vitest";
import {
  EMPTY_BAG,
  STAMP_SOUVENIR,
  floatingSouvenir,
  isTravelling,
  parseBag,
  souvenirById,
  souvenirCount,
  souvenirFor,
  souvenirTripKey,
  souvenirUnlocked,
  withSouvenir,
  withWorn,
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

  it("wears only collected items and toggles off", () => {
    const bag = withSouvenir(EMPTY_BAG, "jeju", "t");
    expect(withWorn(bag, "busan").worn).toBeNull();
    const worn = withWorn(bag, "jeju");
    expect(worn.worn).toBe("jeju");
    expect(withWorn(worn, "jeju").worn).toBeNull();
  });

  it("parses defensively", () => {
    expect(parseBag("{bad")).toEqual(EMPTY_BAG);
    expect(parseBag(JSON.stringify({ items: { busan: ["a", "a", 3], nowhere: ["x"] }, worn: "nowhere" }))).toEqual({ items: { busan: ["a"] }, worn: null });
    expect(parseBag(JSON.stringify({ items: { jeju: ["t"] }, worn: "jeju" })).worn).toBe("jeju");
  });

  it("floats the trip item while travelling, otherwise the worn one", () => {
    const bag = withWorn(withSouvenir(EMPTY_BAG, "jeju", "t"), "jeju");
    const busan = souvenirById("busan");
    expect(floatingSouvenir(bag, busan, true)?.id).toBe("busan");
    expect(floatingSouvenir(bag, busan, false)?.id).toBe("jeju");
    expect(floatingSouvenir(EMPTY_BAG, busan, false)).toBeNull();
  });

  it("keeps long draft keys short and stable", () => {
    const long = JSON.stringify({ title: "x".repeat(400) });
    expect(souvenirTripKey(long)).toBe(souvenirTripKey(long));
    expect(souvenirTripKey(long).length).toBeLessThanOrEqual(40);
    expect(souvenirTripKey("abc")).toBe("abc");
    expect(souvenirTripKey(long + "1")).not.toBe(souvenirTripKey(long));
  });
});
