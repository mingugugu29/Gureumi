import { describe, expect, it } from "vitest";
import {
  autoFillDay,
  DEFAULT_SLOTS,
  excludeFrom,
  nameKey,
  pickOne,
  rankCandidates,
  sampleCandidates,
  stopFromRecommended,
  type CandidatesByCategory,
} from "@/modules/trip/recommend";
import type { CourseCategory, LatLng, Place } from "@/types";
import { makePlace, makeStop } from "./helpers";

const C: LatLng = { lat: 37.5, lng: 127.0 };
const none = { placeIds: new Set<string>(), names: new Set<string>() };

function p(id: string, category: CourseCategory, dLng: number, extra: Partial<Place> = {}): Place {
  return makePlace({ placeId: id, category, location: { lat: 37.5, lng: 127 + dLng }, name: id, ...extra });
}

describe("nameKey", () => {
  it("공백·지점명을 떼어 같은 체인을 같게 본다", () => {
    expect(nameKey("스타벅스 전주한옥마을점")).toBe(nameKey("스타벅스"));
    expect(nameKey("베테랑 칼국수")).toBe("베테랑칼국수");
    expect(nameKey(undefined)).toBe("");
  });
});

describe("rankCandidates", () => {
  it("평점·리뷰 많은 곳이 앞, 리뷰 3개 만점은 앞서지 못한다", () => {
    const a = p("A", "cafe", 0.001, { rating: 5.0, userRatingCount: 3 });
    const b = p("B", "cafe", 0.001, { rating: 4.5, userRatingCount: 3000 });
    expect(rankCandidates([a, b], C, none).map((x) => x.placeId)).toEqual(["B", "A"]);
  });

  it("같은 체인이면 품질 높은 지점이 남는다", () => {
    const low = p("LOW", "cafe", 0.001, { name: "스타벅스 A점", rating: 3.0, userRatingCount: 5 });
    const high = p("HIGH", "cafe", 0.001, { name: "스타벅스 B점", rating: 4.8, userRatingCount: 900 });
    expect(rankCandidates([low, high], C, none).map((x) => x.placeId)).toEqual(["HIGH"]);
  });

  it("제외 목록과 같은 이름(체인)을 뺀다", () => {
    const a = p("A", "cafe", 0.001, { name: "스타벅스 A점" });
    const b = p("B", "cafe", 0.002, { name: "스타벅스 B점" });
    const c = p("C", "cafe", 0.003, { name: "다른카페" });
    const out = rankCandidates([a, b, c], C, { placeIds: new Set(["C"]), names: new Set() });
    expect(out.map((x) => x.placeId)).toEqual(["A"]);
  });
});

describe("pickOne", () => {
  const cands: CandidatesByCategory = {
    restaurant: [p("R1", "restaurant", 0.001, { rating: 4.8, userRatingCount: 500 }), p("R2", "restaurant", 0.002)],
    cafe: [p("K1", "cafe", 0.001)],
    activity: [],
  };

  it("지정한 분류의 1등", () => {
    expect(pickOne(cands, "restaurant", C, none)?.place.placeId).toBe("R1");
  });

  it("후보 없는 분류는 null", () => {
    expect(pickOne(cands, "activity", C, none)).toBeNull();
  });

  it("랜덤은 후보 있는 분류에서만 고른다", () => {
    for (const r of [0, 0.49, 0.5, 0.99]) {
      const out = pickOne(cands, "random", C, none, () => r);
      expect(out).not.toBeNull();
      expect(["restaurant", "cafe"]).toContain(out!.category);
    }
  });

  it("이미 담긴 곳은 다시 고르지 않는다", () => {
    const exclude = excludeFrom([makeStop("s1", 1024, { place: cands.restaurant[0] })]);
    expect(pickOne(cands, "restaurant", C, exclude)?.place.placeId).toBe("R2");
  });

  it("랜덤: 제외 뒤 빈 분류는 뽑지 않는다", () => {
    // 카페 1곳이 이미 담겨 있으면 카페는 비고, 랜덤은 늘 밥에서 나와야 한다
    const exclude = excludeFrom([makeStop("s1", 1024, { place: cands.cafe[0] })]);
    for (const r of [0, 0.3, 0.6, 0.99]) {
      expect(pickOne(cands, "random", C, exclude, () => r)?.category).toBe("restaurant");
    }
  });

  it("모든 분류가 비면 랜덤도 null", () => {
    expect(pickOne({ restaurant: [], cafe: [], activity: [] }, "random", C, none)).toBeNull();
  });
});

describe("autoFillDay", () => {
  it("기본 구성 밥·놀거리·카페·놀거리·밥 순서로 채운다", () => {
    const out = autoFillDay(sampleCandidates(C), C);
    expect(out.missing).toBe(0);
    expect(out.picks.map((x) => x.category)).toEqual([...DEFAULT_SLOTS]);
  });

  it("같은 곳을 두 번 넣지 않는다", () => {
    const out = autoFillDay(sampleCandidates(C), C);
    const ids = out.picks.map((x) => x.place.placeId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("후보가 모자라면 채운 만큼만 + 모자란 수", () => {
    const cands: CandidatesByCategory = {
      restaurant: [p("R1", "restaurant", 0.001)],
      cafe: [],
      activity: [p("A1", "activity", 0.002)],
    };
    const out = autoFillDay(cands, C);
    expect(out.picks.map((x) => x.place.placeId)).toEqual(["R1", "A1"]);
    expect(out.missing).toBe(3); // 놀거리2·카페·밥2
  });

  it("다음 곳은 지금 위치에서 가까운 후보", () => {
    // 동쪽 끝 놀거리를 먼저 가면, 다음 카페는 그 근처(동쪽) 것을 고른다
    const cands: CandidatesByCategory = {
      restaurant: [p("R", "restaurant", 0.03)],
      activity: [p("A", "activity", 0.05)],
      cafe: [p("Kwest", "cafe", -0.05), p("Keast", "cafe", 0.051)],
    };
    const out = autoFillDay(cands, C, undefined, ["restaurant", "activity", "cafe"]);
    expect(out.picks.map((x) => x.place.placeId)).toEqual(["R", "A", "Keast"]);
  });

  it("이미 담긴 곳은 빼고 채운다", () => {
    const s = sampleCandidates(C);
    const exclude = excludeFrom([makeStop("s1", 1024, { place: s.restaurant[0] })]);
    const out = autoFillDay(s, C, exclude);
    expect(out.picks.some((x) => x.place.placeId === s.restaurant[0].placeId)).toBe(false);
  });
});

describe("stopFromRecommended / sampleCandidates", () => {
  it("추천 Stop 은 source=recommend, 투표 없음, 짧은 임시 id", () => {
    const s = stopFromRecommended({ dayId: "d1", sortKey: 2048, place: p("X", "cafe", 0), addedBy: null, newId: () => "abc" });
    expect(s).toMatchObject({ id: "rec_abc", dayId: "d1", sortKey: 2048, source: "recommend", voters: [], status: "candidate" });
  });

  it("샘플 id 는 중심마다 다르다(저장소에서 섞이지 않게)", () => {
    const a = sampleCandidates(C).cafe[0].placeId;
    const b = sampleCandidates({ lat: 35.8, lng: 127.1 }).cafe[0].placeId;
    expect(a).not.toBe(b);
  });

  it("샘플 후보는 분류마다 6곳, 이름에 '샘플'", () => {
    const s = sampleCandidates(C);
    for (const cat of ["restaurant", "cafe", "activity"] as const) {
      expect(s[cat]).toHaveLength(6);
      expect(s[cat].every((x) => x.name?.startsWith("샘플") && x.category === cat)).toBe(true);
    }
  });
});
