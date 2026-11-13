import { describe, expect, it } from "vitest";
import { extractFromVideo, extractFromVideos, searchQueryFor } from "@/modules/youtube/extractPlaces";

const v = (description: string, title = "먹방", videoId = "vid1") => ({ videoId, title, description });

describe("extractFromVideo", () => {
  it("pairs a labeled name with the labeled address below it", () => {
    const out = extractFromVideo(v("오늘은 참치!\n📍상호명: 은행골\n📍주소: 서울 강남구 테헤란로 123 1층\n영업시간 11:00~22:00"));
    expect(out).toEqual([{ name: "은행골", address: "서울 강남구 테헤란로 123 1층", videoId: "vid1" }]);
  });

  it("reads several stores in one description", () => {
    const out = extractFromVideo(
      v("▶ 가게: 전주 베테랑\n주소 : 전북 전주시 완산구 경기전길 135\n\n▶ 가게: 외할머니솜씨\n주소 : 전북 전주시 완산구 은행로 39"),
    );
    expect(out.map((c) => c.name)).toEqual(["전주 베테랑", "외할머니솜씨"]);
    expect(out[1].address).toBe("전북 전주시 완산구 은행로 39");
  });

  it("reads 'name - address' on one line and cuts phone numbers", () => {
    const out = extractFromVideo(v("1. 해운대 암소갈비 - 부산 해운대구 중동2로10번길 32-10 ☎ 051-746-0033"));
    expect(out).toEqual([{ name: "해운대 암소갈비", address: "부산 해운대구 중동2로10번길 32-10", videoId: "vid1" }]);
  });

  it("keeps an address-only line, and a name without address", () => {
    expect(extractFromVideo(v("서울 마포구 와우산로 21"))).toEqual([{ name: null, address: "서울 마포구 와우산로 21", videoId: "vid1" }]);
    expect(extractFromVideo(v("상호: 할매국밥\n구독과 좋아요 부탁드려요"))).toEqual([{ name: "할매국밥", address: null, videoId: "vid1" }]);
  });

  it("ignores channel boilerplate and links", () => {
    const out = extractFromVideo(v("비즈니스 문의: abc@example.com\n인스타그램: https://instagram.com/x\n구독 좋아요 알림설정!"));
    expect(out).toEqual([]);
  });

  it("uses a [bracket] title only to name an address that has no name", () => {
    expect(extractFromVideo(v("주소: 대구 중구 동성로 1", "[미성당] 납작만두 먹방"))[0]).toMatchObject({ name: "미성당" });
    expect(extractFromVideo(v("오늘도 맛있게", "[미성당] 납작만두 먹방"))).toEqual([]);
  });
});

describe("extractFromVideos / searchQueryFor", () => {
  it("merges the same store across videos", () => {
    const d = "상호명: 은행골\n주소: 서울 강남구 테헤란로 123";
    const out = extractFromVideos([v(d, "a", "v1"), v(d, "b", "v2")]);
    expect(out).toHaveLength(1);
    expect(out[0].videoIds).toEqual(["v1", "v2"]);
  });

  it("marks name-only searches as approximate", () => {
    expect(searchQueryFor({ name: "은행골", address: "서울 강남구 테헤란로 123" })).toEqual({ query: "은행골 서울 강남구 테헤란로 123", approximate: false });
    expect(searchQueryFor({ name: "은행골", address: null })).toEqual({ query: "은행골", approximate: true });
    expect(searchQueryFor({ name: null, address: null })).toBeNull();
  });
});
