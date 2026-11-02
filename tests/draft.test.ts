import { describe, expect, it } from "vitest";
import {
  canCreate,
  draftToQuery,
  durationLabel,
  emptyDraft,
  nightsAndDays,
  queryToDraft,
  shortPlaceName,
  suggestTitle,
  validateDraft,
  type TripDraft,
} from "@/modules/trip/draft";

function validDraft(overrides: Partial<TripDraft> = {}): TripDraft {
  return {
    title: "",
    placeName: "전주",
    base: { lat: 35.816, lng: 127.151 },
    startDate: "2026-11-07",
    endDate: "2026-11-08",
    moodIds: ["aesthetic"],
    ...overrides,
  };
}

describe("nightsAndDays / durationLabel", () => {
  it("당일치기", () => {
    expect(nightsAndDays("2026-11-07", "2026-11-07")).toEqual({ nights: 0, days: 1 });
    expect(durationLabel("2026-11-07", "2026-11-07")).toBe("당일치기");
  });

  it("1박2일", () => {
    expect(durationLabel("2026-11-07", "2026-11-08")).toBe("1박2일");
  });

  it("3박4일", () => {
    expect(durationLabel("2026-11-07", "2026-11-10")).toBe("3박4일");
  });
});

describe("suggestTitle", () => {
  it("여행지 + 기간으로 지어준다", () => {
    expect(suggestTitle("전주", "2026-11-07", "2026-11-08")).toBe("전주 1박2일");
  });

  it("당일치기도 자연스럽게", () => {
    expect(suggestTitle("성수", "2026-11-07", "2026-11-07")).toBe("성수 당일치기");
  });

  it("날짜가 아직 없으면 여행지만", () => {
    expect(suggestTitle("전주", "", "")).toBe("전주");
  });

  it("여행지가 없으면 빈 문자열", () => {
    expect(suggestTitle("", "2026-11-07", "2026-11-08")).toBe("");
  });

  it("날짜가 뒤집힌 중간 상태에서도 터지지 않는다", () => {
    expect(suggestTitle("전주", "2026-11-09", "2026-11-07")).toBe("전주");
  });
});

describe("shortPlaceName", () => {
  it("장소명이 있으면 그대로 쓴다", () => {
    expect(shortPlaceName("대한민국 전라북도 전주시 …", "전주 한옥마을")).toBe(
      "전주 한옥마을",
    );
  });

  it("긴 주소에서 시/군/구를 뽑는다", () => {
    expect(shortPlaceName("대한민국 전라북도 전주시 완산구 태조로 44")).toBe(
      "전주시",
    );
  });

  it("'대한민국' 접두어를 떼어낸다", () => {
    expect(shortPlaceName("대한민국 서울특별시")).toBe("서울특별시");
  });

  it("빈 주소면 빈 문자열", () => {
    expect(shortPlaceName("")).toBe("");
  });
});

describe("validateDraft", () => {
  it("다 채우면 통과", () => {
    expect(validateDraft(validDraft())).toEqual([]);
    expect(canCreate(validDraft())).toBe(true);
  });

  it("빈 입력이면 여행지·날짜를 지적한다", () => {
    const errors = validateDraft(emptyDraft());
    expect(errors.some((e) => e.includes("여행지"))).toBe(true);
    expect(errors.some((e) => e.includes("날짜"))).toBe(true);
  });

  it("종료일이 앞서면 막는다", () => {
    const errors = validateDraft(
      validDraft({ startDate: "2026-11-09", endDate: "2026-11-07" }),
    );
    expect(errors.some((e) => e.includes("앞설 수 없"))).toBe(true);
  });

  it("상한(30일)을 넘으면 막는다", () => {
    const errors = validateDraft(
      validDraft({ startDate: "2026-01-01", endDate: "2026-12-31" }),
    );
    expect(errors.some((e) => e.includes("최대"))).toBe(true);
  });
});

describe("draftToQuery / queryToDraft 왕복", () => {
  it("값이 그대로 돌아온다", () => {
    const original = validDraft({ title: "내 전주 여행" });
    const restored = queryToDraft(
      Object.fromEntries(draftToQuery(original).entries()),
    );
    expect(restored?.title).toBe("내 전주 여행");
    expect(restored?.placeName).toBe("전주");
    expect(restored?.startDate).toBe("2026-11-07");
    expect(restored?.endDate).toBe("2026-11-08");
    expect(restored?.moodIds).toEqual(["aesthetic"]);
    expect(restored?.base?.lat).toBeCloseTo(35.816, 5);
  });

  it("제목을 비워두면 제안 제목이 실린다", () => {
    const params = draftToQuery(validDraft());
    expect(params.get("title")).toBe("전주 1박2일");
  });

  it("쿼리가 없으면 null (샘플로 폴백)", () => {
    expect(queryToDraft({})).toBeNull();
  });

  it("좌표가 범위를 벗어나면 null", () => {
    expect(
      queryToDraft({ lat: "999", lng: "127", start: "2026-11-07", end: "2026-11-08" }),
    ).toBeNull();
  });

  it("날짜가 뒤집혀 있으면 null", () => {
    expect(
      queryToDraft({
        lat: "35.8",
        lng: "127.1",
        start: "2026-11-09",
        end: "2026-11-07",
      }),
    ).toBeNull();
  });

  it("알 수 없는 무드는 버린다", () => {
    const restored = queryToDraft({
      lat: "35.8",
      lng: "127.1",
      start: "2026-11-07",
      end: "2026-11-08",
      moods: "quiet,해킹시도,value",
    });
    expect(restored?.moodIds).toEqual(["quiet", "value"]);
  });
});
