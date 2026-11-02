import { describe, expect, it } from "vitest";
import {
  buildNearbyBody,
  normalizeNearbyPlace,
} from "@/modules/recommendation/nearby";
import {
  normalizeDetails,
  priceLevelToNumber,
  type RawPlace,
} from "@/modules/recommendation/details";

const raw: RawPlace = {
  id: "ChIJxxx",
  location: { latitude: 37.5, longitude: 127.1 },
  displayName: { text: "테스트 카페" },
  rating: 4.4,
  userRatingCount: 320,
  priceLevel: "PRICE_LEVEL_MODERATE",
  currentOpeningHours: { weekdayDescriptions: ["월: 09:00~22:00"] },
  googleMapsUri: "https://maps.google.com/?cid=1",
  photos: [{ name: "places/ChIJxxx/photos/abc" }],
  types: ["cafe"],
  primaryType: "cafe",
};

describe("priceLevelToNumber", () => {
  it("enum → 숫자", () => {
    expect(priceLevelToNumber("PRICE_LEVEL_FREE")).toBe(0);
    expect(priceLevelToNumber("PRICE_LEVEL_INEXPENSIVE")).toBe(1);
    expect(priceLevelToNumber("PRICE_LEVEL_VERY_EXPENSIVE")).toBe(4);
    expect(priceLevelToNumber(undefined)).toBeUndefined();
    expect(priceLevelToNumber("UNKNOWN")).toBeUndefined();
  });
});

describe("normalizeNearbyPlace", () => {
  it("RawPlace → Place(카테고리 부여, 좌표/필드 매핑)", () => {
    const p = normalizeNearbyPlace(raw, "cafe");
    expect(p.placeId).toBe("ChIJxxx");
    expect(p.category).toBe("cafe");
    expect(p.location).toEqual({ lat: 37.5, lng: 127.1 });
    expect(p.rating).toBe(4.4);
    expect(p.priceLevel).toBe(2);
    expect(p.types).toContain("cafe");
    expect(p.photoName).toBe("places/ChIJxxx/photos/abc");
  });
});

describe("normalizeDetails", () => {
  it("RawPlace → payload(사진 name + 좌표 포함)", () => {
    const d = normalizeDetails(raw);
    expect(d.placeId).toBe("ChIJxxx");
    expect(d.name).toBe("테스트 카페");
    expect(d.photoName).toBe("places/ChIJxxx/photos/abc");
    expect(d.location).toEqual({ lat: 37.5, lng: 127.1 });
  });
});

describe("buildNearbyBody", () => {
  it("locationRestriction.circle 에 좌표/반경 매핑", () => {
    const body = buildNearbyBody({
      center: { lat: 37.5, lng: 127.0 },
      radiusM: 1500,
      category: "restaurant",
    });
    expect(body.locationRestriction.circle.radius).toBe(1500);
    expect(body.locationRestriction.circle.center).toEqual({
      latitude: 37.5,
      longitude: 127.0,
    });
    expect(body.includedTypes).toContain("restaurant");
  });
});
