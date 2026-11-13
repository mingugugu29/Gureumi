import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_LOOKUPS, lookupOrder, nearbyYoutubePlaces, sameStoreName } from "@/modules/youtube/nearbyPlaces";

const base = { lat: 37.5, lng: 127.0 };
const found = (id: string, name: string, dLat: number) => ({
  placeId: id,
  name,
  location: { lat: base.lat + dLat, lng: base.lng },
  address: "주소",
  types: ["restaurant"],
  primaryType: "korean_restaurant",
});

describe("nearbyYoutubePlaces", () => {
  it("keeps only places within the radius, nearest first", () => {
    const out = nearbyYoutubePlaces(
      [
        { candidate: { name: "먼곳", address: "a", videoIds: ["v1"] }, found: found("p1", "먼곳", 0.5), approximate: false }, // ~55km
        { candidate: { name: "가까운곳", address: "b", videoIds: ["v2"] }, found: found("p2", "가까운곳", 0.01), approximate: false },
        { candidate: { name: "중간", address: "c", videoIds: ["v3"] }, found: found("p3", "중간", 0.05), approximate: false },
      ],
      base,
      20,
    );
    expect(out.map((p) => p.placeId)).toEqual(["p2", "p3"]);
    expect(out[0].category).toBe("restaurant");
  });

  it("drops a name-only match whose found name is a different store", () => {
    const out = nearbyYoutubePlaces(
      [
        { candidate: { name: "할매국밥", address: null, videoIds: ["v1"] }, found: found("p1", "스타벅스 강남점", 0.01), approximate: true },
        { candidate: { name: "할매국밥", address: null, videoIds: ["v2"] }, found: found("p2", "할매국밥 본점", 0.02), approximate: true },
      ],
      base,
      20,
    );
    expect(out.map((p) => p.placeId)).toEqual(["p2"]);
    expect(out[0].approximate).toBe(true);
  });

  it("merges videos that point to the same place", () => {
    const out = nearbyYoutubePlaces(
      [
        { candidate: { name: "은행골", address: "x", videoIds: ["v1"] }, found: found("p1", "은행골", 0.01), approximate: false },
        { candidate: { name: null, address: "x", videoIds: ["v2"] }, found: found("p1", "은행골", 0.01), approximate: false },
      ],
      base,
      20,
    );
    expect(out).toHaveLength(1);
    expect(out[0].videoIds).toEqual(["v1", "v2"]);
  });
});

describe("helpers", () => {
  it("matches store names loosely but not unrelated ones", () => {
    expect(sameStoreName("은행골", "은행골 본점")).toBe(true);
    expect(sameStoreName("해운대 암소갈비", "해운대암소갈비집")).toBe(true);
    expect(sameStoreName("할매국밥", "스타벅스")).toBe(false);
    expect(sameStoreName("가", "가나다")).toBe(false);
  });

  it("looks up addressed stores first", () => {
    const order = lookupOrder([
      { name: "a", address: null, videoIds: ["1", "2", "3"] },
      { name: "b", address: "서울", videoIds: ["1"] },
    ]);
    expect(order[0].name).toBe("b");
    expect(MAX_LOOKUPS).toBeLessThanOrEqual(30);
  });
});

describe("lib/youtube with a fake network", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    process.env.YOUTUBE_API_KEY = "test-yt-key";
    process.env.GOOGLE_PLACES_API_KEY = "test-places-key";
    (globalThis as { __ytCache?: Map<string, unknown> }).__ytCache?.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    delete process.env.YOUTUBE_API_KEY;
    delete process.env.GOOGLE_PLACES_API_KEY;
  });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("reads uploads across pages and caches the result", async () => {
    const { channelVideos } = await import("@/lib/youtube");
    fetchMock
      .mockResolvedValueOnce(json({ items: [{ snippet: { title: "채널" }, contentDetails: { relatedPlaylists: { uploads: "UU1" } } }] }))
      .mockResolvedValueOnce(json({ nextPageToken: "n", items: [{ snippet: { title: "a", description: "d", resourceId: { videoId: "v1" } } }] }))
      .mockResolvedValueOnce(json({ items: [{ snippet: { title: "b", description: "e", resourceId: { videoId: "v2" } } }] }));
    const id = "UC" + "x".repeat(22);
    const r = await channelVideos(id);
    expect(r.videos.map((v) => v.videoId)).toEqual(["v1", "v2"]);
    await channelVideos(id);
    expect(fetchMock).toHaveBeenCalledTimes(3); // 두 번째는 기억한 값
    expect(String(fetchMock.mock.calls[0][0])).not.toContain("test-places-key");
  });

  it("turns quota errors into a clear message", async () => {
    const { searchChannels, YoutubeError } = await import("@/lib/youtube");
    fetchMock.mockResolvedValueOnce(json({ error: { errors: [{ reason: "quotaExceeded" }] } }, 403));
    await expect(searchChannels("먹방")).rejects.toBeInstanceOf(YoutubeError);
  });

  it("finds a place with the server key in a header, not the URL", async () => {
    const { findPlace } = await import("@/lib/youtube");
    fetchMock.mockResolvedValueOnce(json({ places: [{ id: "pid", displayName: { text: "은행골" }, location: { latitude: 37.5, longitude: 127 }, formattedAddress: "서울", types: ["restaurant"] }] }));
    const p = await findPlace("은행골 서울", null);
    expect(p).toMatchObject({ placeId: "pid", name: "은행골" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).not.toContain("test-places-key");
    expect((init as RequestInit).headers).toMatchObject({ "X-Goog-Api-Key": "test-places-key" });
  });
});

describe("confidence notes", () => {
  it("explains why a result might not be the store in the video", () => {
    const [mismatch] = nearbyYoutubePlaces(
      [{ candidate: { name: "옛날국수", address: "서울 강남구", videoIds: ["v1"] }, found: found("p1", "스타벅스", 0.01), approximate: false }],
      base,
      20,
    );
    expect(mismatch.note).toContain("옛날국수");
    const [addressOnly] = nearbyYoutubePlaces(
      [{ candidate: { name: null, address: "서울 강남구", videoIds: ["v1"] }, found: found("p2", "어떤 건물", 0.01), approximate: false }],
      base,
      20,
    );
    expect(addressOnly.note).toContain("주소만");
    const [exact] = nearbyYoutubePlaces(
      [{ candidate: { name: "은행골", address: "서울", videoIds: ["v1"] }, found: found("p3", "은행골", 0.01), approximate: false }],
      base,
      20,
    );
    expect(exact.note).toBeNull();
  });
});
