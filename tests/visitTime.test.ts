import { describe, expect, it } from "vitest";
import { decodeNote, encodeNote } from "@/modules/trip/visitTime";

describe("visitTime ↔ note", () => {
  it("시각 + 메모 왕복", () => {
    const saved = encodeNote("웨이팅 길다던데", "10:00");
    expect(saved).toBe("⏰10:00 웨이팅 길다던데");
    expect(decodeNote(saved)).toEqual({ note: "웨이팅 길다던데", visitTime: "10:00" });
  });

  it("메모 없이 시각만", () => {
    expect(encodeNote(null, "09:30")).toBe("⏰09:30");
    expect(decodeNote("⏰09:30")).toEqual({ note: null, visitTime: "09:30" });
  });

  it("시각이 없거나 이상하면 메모 그대로", () => {
    expect(encodeNote("메모", undefined)).toBe("메모");
    expect(encodeNote("메모", "25:00")).toBe("메모");
    expect(encodeNote(null, undefined)).toBeNull();
  });

  it("표식 없는 메모는 건드리지 않는다", () => {
    expect(decodeNote("10:00 에 만나요")).toEqual({ note: "10:00 에 만나요" });
    expect(decodeNote(null)).toEqual({ note: null });
    expect(decodeNote("⏰99:00 이상한 값")).toEqual({ note: "⏰99:00 이상한 값" });
  });
});
