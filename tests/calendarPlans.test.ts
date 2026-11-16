import { describe, expect, it } from "vitest";
import { addMonths, inRange, monthGrid, pickRange, toIso, weekdayKo } from "@/modules/trip/calendar";
import {
  applyDraftPlans,
  DRAFT_PLANS_KEY,
  isValidTime,
  readDraftPlans,
  sanitizePlan,
  saveDraftPlans,
  sortPlans,
  suggestNextTime,
  type DraftPlan,
} from "@/modules/trip/draftPlans";
import { tripFromDraft } from "@/modules/trip/mock";
import type { PlaceSelection } from "@/modules/location/geocode";

describe("calendar", () => {
  it("2026년 11월은 일요일에 시작, 6주 42칸", () => {
    const g = monthGrid(2026, 10);
    expect(g).toHaveLength(6);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g[0][0]).toEqual({ iso: "2026-11-01", day: 1, inMonth: true });
    expect(g[4][1].iso).toBe("2026-11-30");
    expect(g[4][2].inMonth).toBe(false);
  });

  it("앞 달 날짜로 첫 주를 채운다", () => {
    const g = monthGrid(2026, 11); // 12월 1일 = 화
    expect(g[0][0]).toEqual({ iso: "2026-11-29", day: 29, inMonth: false });
    expect(g[0][2].iso).toBe("2026-12-01");
  });

  it("달 넘기기는 연도를 넘는다", () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, month0: 0 });
    expect(addMonths(2026, 0, -1)).toEqual({ year: 2025, month0: 11 });
  });

  it("toIso 는 넘친 날을 다음 달로", () => {
    expect(toIso(2026, 1, 29)).toBe("2026-03-01");
  });

  it("기간 고르기: 시작 → 끝, 앞을 누르면 새 시작, 같은 날은 당일", () => {
    let r = pickRange({ start: "", end: "" }, "2026-11-16");
    expect(r).toEqual({ start: "2026-11-16", end: "" });
    expect(pickRange(r, "2026-11-14")).toEqual({ start: "2026-11-14", end: "" });
    expect(pickRange(r, "2026-11-16")).toEqual({ start: "2026-11-16", end: "2026-11-16" });
    r = pickRange(r, "2026-11-18");
    expect(r).toEqual({ start: "2026-11-16", end: "2026-11-18" });
    expect(pickRange(r, "2026-11-20")).toEqual({ start: "2026-11-20", end: "" });
  });

  it("범위 안·밖", () => {
    const r = { start: "2026-11-16", end: "2026-11-18" };
    expect(inRange("2026-11-17", r)).toBe(true);
    expect(inRange("2026-11-19", r)).toBe(false);
    expect(inRange("2026-11-16", { start: "2026-11-16", end: "" })).toBe(true);
  });

  it("요일", () => {
    expect(weekdayKo("2026-11-16")).toBe("월");
  });
});

const sel = (name: string, lng = 127.15): PlaceSelection => ({
  location: { lat: 35.81, lng },
  formattedAddress: `전북 전주시 ${name}`,
  displayName: name,
  placeId: `pid_${name}`,
  types: ["tourist_attraction"],
});
const plan = (id: string, date: string, time: string, name: string): DraftPlan => ({ id, date, time, place: sel(name) });

const BASE = { lat: 35.81, lng: 127.15 };

function memStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
}

describe("draftPlans", () => {
  it("시간 형식", () => {
    expect(isValidTime("09:30")).toBe(true);
    expect(isValidTime("24:00")).toBe(false);
    expect(isValidTime("9:30")).toBe(false);
  });

  it("날짜·시간 순, 같은 시간은 적은 순", () => {
    const out = sortPlans([
      plan("a", "2026-11-17", "09:00", "A"),
      plan("b", "2026-11-16", "12:00", "B"),
      plan("c", "2026-11-16", "10:00", "C"),
      plan("d", "2026-11-16", "10:00", "D"),
    ]);
    expect(out.map((p) => p.id)).toEqual(["c", "d", "b", "a"]);
  });

  it("다음 시간 제안: 첫 곳 10:00, 그다음 +2시간, 21시까지", () => {
    expect(suggestNextTime([], "2026-11-16")).toBe("10:00");
    expect(suggestNextTime([plan("a", "2026-11-16", "12:30", "A")], "2026-11-16")).toBe("14:30");
    expect(suggestNextTime([plan("a", "2026-11-16", "20:00", "A")], "2026-11-16")).toBe("21:00");
  });

  it("저장·읽기: 기간·여행지가 같을 때만, 기간 밖 계획은 버린다", () => {
    const s = memStorage();
    saveDraftPlans(s, "2026-11-16", "2026-11-17", BASE, [
      plan("a", "2026-11-16", "10:00", "A"),
      plan("z", "2026-11-20", "10:00", "Z"),
    ]);
    expect(readDraftPlans(s, "2026-11-16", "2026-11-17", BASE).map((p) => p.id)).toEqual(["a"]);
    expect(readDraftPlans(s, "2026-11-16", "2026-11-18", BASE)).toEqual([]);
    // 같은 기간이라도 다른 여행지(다른 초안)면 섞지 않는다
    expect(readDraftPlans(s, "2026-11-16", "2026-11-17", { lat: 37.5, lng: 127 })).toEqual([]);
  });

  it("계획이 없으면 저장값을 지운다, 깨진 값은 빈 배열", () => {
    const s = memStorage();
    s.setItem(DRAFT_PLANS_KEY, "{not json");
    expect(readDraftPlans(s, "2026-11-16", "2026-11-17", BASE)).toEqual([]);
    saveDraftPlans(s, "2026-11-16", "2026-11-17", BASE, []);
    expect(s.m.has(DRAFT_PLANS_KEY)).toBe(false);
  });

  it("주소 왕복(6자리 반올림) 뒤에도 같은 초안으로 본다", () => {
    const s = memStorage();
    const full = { lat: 37.1234555, lng: 127.0000005 }; // 5자리 반올림 경계
    const viaUrl = { lat: Number(full.lat.toFixed(6)), lng: Number(full.lng.toFixed(6)) };
    saveDraftPlans(s, "2026-11-16", "2026-11-16", full, [plan("a", "2026-11-16", "10:00", "A")]);
    expect(readDraftPlans(s, "2026-11-16", "2026-11-16", viaUrl).map((p) => p.id)).toEqual(["a"]);
  });

  it("쓸 때도 이상한 값은 거른다", () => {
    const s = memStorage();
    const bad = { ...plan("b", "2026-11-16", "10:00", "B"), time: "99:99" };
    saveDraftPlans(s, "2026-11-16", "2026-11-16", BASE, [bad as DraftPlan]);
    expect(s.m.has(DRAFT_PLANS_KEY)).toBe(false);
  });

  it("변조된 값은 버리고 알려진 칸만 남긴다", () => {
    const good = plan("a", "2026-11-16", "10:00", "A");
    expect(sanitizePlan({ ...good, place: { ...good.place, location: { lat: NaN, lng: 127 } } })).toBeNull();
    expect(sanitizePlan({ ...good, place: { ...good.place, location: { lat: 91, lng: 127 } } })).toBeNull();
    expect(sanitizePlan({ ...good, time: "25:00" })).toBeNull();
    expect(sanitizePlan({ ...good, date: "2026/11/16" })).toBeNull();
    expect(sanitizePlan({ ...good, place: { location: good.place.location } })).toBeNull(); // 이름·주소 없음
    expect(sanitizePlan({ ...good, place: { ...good.place, types: [1, 2] } })?.place.types).toBeUndefined();
    const extra = sanitizePlan({ ...good, evil: "x", place: { ...good.place, evil: "y" } }) as unknown as Record<string, unknown>;
    expect(extra.evil).toBeUndefined();
    expect((extra.place as Record<string, unknown>).evil).toBeUndefined();
    expect(sanitizePlan(null)).toBeNull();
  });

  it("빈 Day 에 시간 순으로 담고 시각을 붙인다", () => {
    const trip = tripFromDraft({
      title: "",
      placeName: "전주",
      base: { lat: 35.81, lng: 127.15 },
      startDate: "2026-11-16",
      endDate: "2026-11-17",
      moodIds: [],
    });
    const out = applyDraftPlans(
      trip,
      [plan("b", "2026-11-16", "13:00", "전동성당"), plan("a", "2026-11-16", "10:00", "한옥마을"), plan("c", "2026-11-17", "09:00", "오목대")],
      null,
      () => "x",
    );
    expect(out.days[0].stops.map((s) => [s.visitTime, s.place.name])).toEqual([
      ["10:00", "한옥마을"],
      ["13:00", "전동성당"],
    ]);
    expect(out.days[0].stops[0].sortKey).toBeLessThan(out.days[0].stops[1].sortKey);
    expect(out.days[1].stops.map((s) => s.place.name)).toEqual(["오목대"]);
  });

  it("장소가 이미 있는 Day 는 덮지 않는다", () => {
    const trip = tripFromDraft({
      title: "", placeName: "전주", base: { lat: 35.81, lng: 127.15 },
      startDate: "2026-11-16", endDate: "2026-11-16", moodIds: [],
    });
    const once = applyDraftPlans(trip, [plan("a", "2026-11-16", "10:00", "A")], null, () => "1");
    const twice = applyDraftPlans(once, [plan("b", "2026-11-16", "11:00", "B")], null, () => "2");
    expect(twice.days[0].stops.map((s) => s.place.name)).toEqual(["A"]);
  });
});
