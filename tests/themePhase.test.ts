import { describe, expect, it } from "vitest";
import { parsePref, resolveTheme, SEOUL, themePhaseAt } from "@/modules/theme/phase";

const KST = -540;
/** 2026-11-16 한국 시각 hh:mm → epoch ms. 서울 일출 약 07:13, 일몰 약 17:20. */
const at = (hh: number, mm = 0) => Date.UTC(2026, 10, 16, hh - 9, mm);
const phase = (hh: number, mm = 0) => themePhaseAt(at(hh, mm), SEOUL.lat, SEOUL.lng, KST);

describe("themePhaseAt (서울, 2026-11-16)", () => {
  it("새벽은 밤", () => {
    expect(phase(3)).toBe("night");
    expect(phase(6, 0)).toBe("night");
  });
  it("일출 앞뒤는 일출", () => {
    expect(phase(6, 50)).toBe("sunrise");
    expect(phase(7, 40)).toBe("sunrise");
  });
  it("한낮은 낮", () => {
    expect(phase(9)).toBe("day");
    expect(phase(15)).toBe("day");
  });
  it("일몰 앞뒤는 일몰", () => {
    expect(phase(16, 40)).toBe("sunset");
    expect(phase(17, 40)).toBe("sunset");
  });
  it("저녁은 밤", () => {
    expect(phase(18, 30)).toBe("night");
    expect(phase(23)).toBe("night");
  });
  it("여름엔 해가 길다 — 6월 19시는 아직 낮이 아니면 일몰 근처", () => {
    const june7pm = Date.UTC(2026, 5, 21, 19 - 9, 0);
    expect(themePhaseAt(june7pm, SEOUL.lat, SEOUL.lng, KST)).toBe("sunset");
    const june6am = Date.UTC(2026, 5, 21, 6 - 9, 0);
    expect(themePhaseAt(june6am, SEOUL.lat, SEOUL.lng, KST)).toBe("sunrise");
  });
});

describe("resolveTheme", () => {
  it("자동: 밤·일몰은 어둡게, 일출·낮은 밝게", () => {
    expect(resolveTheme("auto", "night")).toEqual({ dark: true, phase: "night" });
    expect(resolveTheme("auto", "sunset")).toEqual({ dark: true, phase: "sunset" });
    expect(resolveTheme("auto", "sunrise")).toEqual({ dark: false, phase: "sunrise" });
    expect(resolveTheme("auto", "day")).toEqual({ dark: false, phase: "day" });
  });
  it("라이트·다크를 고르면 시간과 상관없이", () => {
    expect(resolveTheme("light", "night")).toEqual({ dark: false, phase: "day" });
    expect(resolveTheme("dark", "day")).toEqual({ dark: true, phase: "night" });
  });
  it("모르는 값은 자동(기본)", () => {
    expect(parsePref(null)).toBe("auto");
    expect(parsePref("purple")).toBe("auto");
    expect(parsePref("dark")).toBe("dark");
  });
});
