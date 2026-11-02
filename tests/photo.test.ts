import { describe, expect, it } from "vitest";
import {
  buildPhotoMediaUrl,
  clampPhotoWidth,
  isValidPhotoName,
  photoProxyPath,
} from "@/modules/recommendation/photo";

describe("isValidPhotoName (SSRF 방지)", () => {
  it("유효한 Place Photo resource name 만 허용", () => {
    expect(isValidPhotoName("places/ChIJ_xx-1/photos/AbC-123_xyz")).toBe(true);
  });

  it("형식이 어긋나면 거부", () => {
    expect(isValidPhotoName("")).toBe(false);
    expect(isValidPhotoName("places/abc")).toBe(false);
    expect(isValidPhotoName("photos/abc")).toBe(false);
    expect(isValidPhotoName("places/abc/photos/")).toBe(false);
    // 경로 탈출/외부 URL 차단
    expect(isValidPhotoName("places/abc/photos/../../etc")).toBe(false);
    expect(isValidPhotoName("https://evil.com/x")).toBe(false);
    expect(isValidPhotoName("places/abc/photos/x?key=leak")).toBe(false);
  });
});

describe("clampPhotoWidth (비용/품질 통제)", () => {
  it("범위를 1~1600 으로 제한", () => {
    expect(clampPhotoWidth(800)).toBe(800);
    expect(clampPhotoWidth(99999)).toBe(1600);
    expect(clampPhotoWidth(0)).toBe(1);
    expect(clampPhotoWidth(-50)).toBe(1);
  });

  it("미지정/비정상 값은 fallback", () => {
    expect(clampPhotoWidth(undefined)).toBe(400);
    expect(clampPhotoWidth(NaN)).toBe(400);
    expect(clampPhotoWidth(undefined, 800)).toBe(800);
  });

  it("소수는 반올림", () => {
    expect(clampPhotoWidth(399.6)).toBe(400);
  });
});

describe("photoProxyPath (클라이언트용, 키 미포함)", () => {
  it("내부 프록시 경로 + 인코딩된 name/w", () => {
    const path = photoProxyPath("places/ChIJxxx/photos/abc", 800);
    expect(path.startsWith("/api/places/photo?")).toBe(true);
    expect(path).toContain("name=places%2FChIJxxx%2Fphotos%2Fabc");
    expect(path).toContain("w=800");
    // 키가 절대 들어가면 안 됨
    expect(path).not.toContain("key=");
  });

  it("과도한 width 는 clamp 되어 반영", () => {
    expect(photoProxyPath("places/a/photos/b", 99999)).toContain("w=1600");
  });
});

describe("buildPhotoMediaUrl (서버 전용, 키 포함)", () => {
  it("Google media 엔드포인트 + maxWidthPx + key", () => {
    const url = buildPhotoMediaUrl("places/ChIJxxx/photos/abc", "SECRET", 800);
    expect(url).toContain(
      "https://places.googleapis.com/v1/places/ChIJxxx/photos/abc/media",
    );
    expect(url).toContain("maxWidthPx=800");
    expect(url).toContain("key=SECRET");
  });
});
