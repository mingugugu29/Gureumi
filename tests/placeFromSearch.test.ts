import { describe, expect, it } from "vitest";
import {
  categoryFromGoogleTypes,
  searchedPlaceName,
  stopFromSearch,
  type SearchedPlace,
} from "@/modules/trip/placeFromSearch";

function sel(overrides: Partial<SearchedPlace> = {}): SearchedPlace {
  return {
    location: { lat: 35.815, lng: 127.153 },
    formattedAddress: "대한민국 전북특별자치도 전주시 완산구 기린대로 99",
    displayName: "전주 한옥마을",
    placeId: "ChIJtest",
    ...overrides,
  };
}

describe("categoryFromGoogleTypes", () => {
  it("추천에 쓰는 타입 목록과 같은 결론을 낸다", () => {
    expect(categoryFromGoogleTypes(["restaurant"])).toBe("restaurant");
    expect(categoryFromGoogleTypes(["cafe"])).toBe("cafe");
    expect(categoryFromGoogleTypes(["coffee_shop"])).toBe("cafe");
    expect(categoryFromGoogleTypes(["tourist_attraction"])).toBe("activity");
    expect(categoryFromGoogleTypes(["park"])).toBe("activity");
  });

  it("검색에서만 나오는 동의어도 받는다", () => {
    expect(categoryFromGoogleTypes(["bakery"])).toBe("cafe");
    expect(categoryFromGoogleTypes(["museum"])).toBe("activity");
    expect(categoryFromGoogleTypes(["bar"])).toBe("restaurant");
  });

  it("primaryType 을 types 배열보다 먼저 믿는다", () => {
    // types 에는 포괄 타입이 섞여 들어온다 — 순서도 보장되지 않는다
    expect(
      categoryFromGoogleTypes(
        ["point_of_interest", "establishment", "park"],
        "cafe",
      ),
    ).toBe("cafe");
  });

  it("primaryType 을 모르면 types 에서 찾는다", () => {
    expect(
      categoryFromGoogleTypes(["establishment", "cafe"], "food_store"),
    ).toBe("cafe");
  });

  it("모르면 activity 로 때려넣지 않고 other 를 준다", () => {
    expect(categoryFromGoogleTypes(["train_station"], "train_station")).toBe(
      "other",
    );
    expect(categoryFromGoogleTypes(["lodging"], "hotel")).toBe("other");
    expect(categoryFromGoogleTypes(["hospital"])).toBe("other");
  });

  it("타입이 아예 없어도 터지지 않는다", () => {
    expect(categoryFromGoogleTypes()).toBe("other");
    expect(categoryFromGoogleTypes([], undefined)).toBe("other");
  });
});

describe("searchedPlaceName", () => {
  it("장소명이 있으면 그걸 쓴다", () => {
    expect(searchedPlaceName(sel())).toBe("전주 한옥마을");
  });

  it("장소명이 없으면 주소 첫 조각이라도 보여준다", () => {
    expect(
      searchedPlaceName(
        sel({ displayName: undefined, formattedAddress: "전북 전주시, 완산구" }),
      ),
    ).toBe("전북 전주시");
  });

  it("공백뿐인 이름은 없는 것으로 본다", () => {
    expect(searchedPlaceName(sel({ displayName: "   " }))).not.toBe("   ");
  });

  it("둘 다 없으면 빈 줄 대신 이름을 지어 준다", () => {
    expect(
      searchedPlaceName(sel({ displayName: undefined, formattedAddress: "" })),
    ).toBe("이름 없는 장소");
  });
});

describe("stopFromSearch", () => {
  const base = { dayId: "day_1", sortKey: 2048 };

  it("검색으로 담았다는 걸 남긴다", () => {
    const stop = stopFromSearch({ ...base, selection: sel() });
    expect(stop.source).toBe("search");
    expect(stop.status).toBe("candidate");
  });

  it("무드 점수를 0이 아니라 null 로 둔다 — 안 맞는 게 아니라 안 잰 것이다", () => {
    expect(stopFromSearch({ ...base, selection: sel() }).moodScore).toBeNull();
  });

  it("투표는 0에서 시작하고 내 표도 없다", () => {
    const stop = stopFromSearch({ ...base, selection: sel() });
    expect(stop.voteCount).toBe(0);
    expect(stop.votedByMe).toBe(false);
  });

  it("좌표·이름·타입을 그대로 옮긴다", () => {
    const stop = stopFromSearch({
      ...base,
      selection: sel({ types: ["cafe"], primaryType: "cafe" }),
    });
    expect(stop.place.location).toEqual({ lat: 35.815, lng: 127.153 });
    expect(stop.place.name).toBe("전주 한옥마을");
    expect(stop.place.category).toBe("cafe");
    expect(stop.place.placeId).toBe("ChIJtest");
  });

  it("place_id 가 없어도 Stop 끼리 구분된다", () => {
    let n = 0;
    const make = () =>
      stopFromSearch({
        ...base,
        selection: sel({ placeId: undefined }),
        fallbackId: () => `x${++n}`,
      });
    expect(make().place.placeId).not.toBe(make().place.placeId);
  });

  it("담긴 자리(sortKey)와 Day 를 받은 그대로 쓴다", () => {
    const stop = stopFromSearch({ ...base, selection: sel() });
    expect(stop.dayId).toBe("day_1");
    expect(stop.sortKey).toBe(2048);
  });

  it("같은 장소를 같은 날 두 번 담아도 id 가 겹치지 않는다", () => {
    // 하루에 같은 곳을 두 번 들르는 일정은 정상이다(마이그레이션 0004 주석)
    const a = stopFromSearch({ ...base, selection: sel() });
    const b = stopFromSearch({ ...base, sortKey: 3072, selection: sel() });
    expect(a.id).not.toBe(b.id);
  });

  it("담은 사람을 안 주면 null — 억지로 지어내지 않는다", () => {
    expect(stopFromSearch({ ...base, selection: sel() }).addedBy).toBeNull();
  });
});
