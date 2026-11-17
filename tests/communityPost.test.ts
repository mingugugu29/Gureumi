// 커뮤니티 올리기 규칙(2026-11-17) — 글 검사, 그림 판별, 사진 경로 모양, 사진 줄이기 크기.
import { describe, expect, it } from "vitest";
import {
  BODY_MAX,
  checkPost,
  cleanBody,
  isPhotoPath,
  postedLabel,
  sniffImage,
  THEMES_MAX,
  TITLE_MAX,
} from "@/modules/community/post";
import { fitSize } from "@/modules/community/resizePhoto";
import { isFakePlaceId, routeForShare } from "@/modules/community/post";
import type { Day } from "@/types";
import { makePlace, makeStop } from "./helpers";

const base = { title: "전주 1박2일", region: "전주", themes: ["맛집"], body: "좋았어요", authorName: "구름" };

describe("checkPost", () => {
  it("정상 글은 정리해서 통과", () => {
    const r = checkPost({ ...base, title: "  전주   1박2일 ", themes: ["맛집", "맛집"] });
    expect(r).toEqual({ value: { ...base, title: "전주 1박2일", themes: ["맛집"] } });
  });
  it("제목·지역이 비면 거부", () => {
    expect(checkPost({ ...base, title: "   " })).toEqual({ error: "제목을 적어 주세요" });
    expect(checkPost({ ...base, region: "" })).toEqual({ error: "지역을 적어 주세요" });
  });
  it("길이 상한", () => {
    expect("error" in checkPost({ ...base, title: "가".repeat(TITLE_MAX + 1) })).toBe(true);
    expect("error" in checkPost({ ...base, title: "가".repeat(TITLE_MAX) })).toBe(false);
    expect("error" in checkPost({ ...base, body: "가".repeat(BODY_MAX + 1) })).toBe(true);
  });
  it("모르는 테마·너무 많은 테마는 거부", () => {
    expect(checkPost({ ...base, themes: ["해킹"] })).toEqual({ error: "모르는 테마가 있어요" });
    expect("error" in checkPost({ ...base, themes: ["맛집", "카페", "산책", "역사", "바다", "야경"] })).toBe(true);
    expect(THEMES_MAX).toBe(5);
  });
  it("닉네임이 비면 익명, 길면 12자", () => {
    const empty = checkPost({ ...base, authorName: "  " });
    expect("value" in empty && empty.value.authorName).toBe("익명");
    const long = checkPost({ ...base, authorName: "가".repeat(20) });
    expect("value" in long && Array.from(long.value.authorName).length).toBe(12);
  });
});

describe("cleanBody", () => {
  it("줄바꿈은 남기고 세 줄 이상 빈 줄은 줄인다", () => {
    expect(cleanBody("  첫 줄  \r\n\n\n\n 둘째   줄 ")).toBe("첫 줄\n\n둘째 줄");
  });
});

describe("sniffImage", () => {
  it("JPEG·PNG·WEBP 를 앞 바이트로 알아본다", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    const webp = new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ");
    expect(sniffImage(webp)).toBe("image/webp");
  });
  it("그림이 아니면 null (이름만 .jpg 인 HTML 등)", () => {
    expect(sniffImage(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(sniffImage(new Uint8Array([]))).toBeNull();
  });
});

describe("isPhotoPath", () => {
  it("서버가 만든 uuid 경로만", () => {
    expect(isPhotoPath("0b7c0f3e-1d2a-4c5b-9e8f-123456789abc.jpg")).toBe(true);
    expect(isPhotoPath("../secret.jpg")).toBe(false);
    expect(isPhotoPath("p_abc/0b7c0f3e-1d2a-4c5b-9e8f-123456789abc.jpg")).toBe(false);
    expect(isPhotoPath("0b7c0f3e-1d2a-4c5b-9e8f-123456789abc.svg")).toBe(false);
    expect(isPhotoPath(42)).toBe(false);
  });
});

describe("fitSize", () => {
  it("긴 변을 1600 으로 비율 유지", () => {
    expect(fitSize(4000, 3000)).toEqual({ w: 1600, h: 1200 });
    expect(fitSize(3000, 4000)).toEqual({ w: 1200, h: 1600 });
    expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 });
  });
});

describe("postedLabel", () => {
  const now = new Date("2026-11-17T12:00:00+09:00").getTime();
  it("방금 / 분 / 시간", () => {
    expect(postedLabel(new Date(now - 10_000).toISOString(), now)).toBe("방금");
    expect(postedLabel(new Date(now - 5 * 60_000).toISOString(), now)).toBe("5분 전");
    expect(postedLabel(new Date(now - 3 * 3600_000).toISOString(), now)).toBe("3시간 전");
  });
  it("하루 넘으면 날짜, 이상한 값이면 빈칸", () => {
    expect(postedLabel(new Date(now - 3 * 86400_000).toISOString(), now)).toMatch(/^11\.1[34]$/);
    expect(postedLabel("nope", now)).toBe("");
  });
});

describe("routeForShare — 저장 없이 바로 올릴 루트", () => {
  const day = (dayIndex: number, stops: Day["stops"]): Day => ({
    id: `d${dayIndex}`,
    tripId: "t",
    dayIndex,
    date: null,
    memo: null,
    totalDistM: null,
    stops,
  });
  const real = (id: string, key: number, name: string) =>
    makeStop(id, key, { place: makePlace({ placeId: `ChIJ_${id}`, name, location: { lat: 35.8, lng: 127.1 } }) });

  it("Day 순서·sortKey 순서로, 가짜 장소는 빼고 센다", () => {
    const out = routeForShare([
      day(2, [real("c", 1, "카페")]),
      day(1, [
        real("b", 2, "둘째"),
        makeStop("m", 0, { place: makePlace({ placeId: "mock_d1_1", name: "예시" }) }),
        real("a", 1, "첫째"),
        makeStop("s", 3, { place: makePlace({ placeId: "sample_37_127_1000_cafe_1", name: "샘플" }) }),
      ]),
    ]);
    expect(out.names).toEqual([["첫째", "둘째"], ["카페"]]);
    expect(out.days[0].map((s) => s.placeId)).toEqual(["ChIJ_a", "ChIJ_b"]);
    expect(out.days[0][0]).toMatchObject({ lat: 35.8, lng: 127.1, category: "restaurant" });
    expect(out.days[0][0].display).toMatchObject({ name: "첫째" });
    expect(out.skipped).toBe(2);
  });

  it("빈 Day 도 자리를 지킨다", () => {
    const out = routeForShare([day(1, []), day(2, [real("x", 1, "X")])]);
    expect(out.days.map((d) => d.length)).toEqual([0, 1]);
  });

  it("isFakePlaceId", () => {
    expect(isFakePlaceId("mock_day_1_1")).toBe(true);
    expect(isFakePlaceId("sample_x")).toBe(true);
    expect(isFakePlaceId("ChIJabc")).toBe(false);
  });
});
