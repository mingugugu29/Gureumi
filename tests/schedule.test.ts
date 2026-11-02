import { describe, expect, it } from "vitest";
import {
  MAX_TRIP_DAYS,
  buildDaySkeleton,
  dateOfDay,
  dayCount,
} from "@/modules/trip/schedule";

describe("dayCount", () => {
  it("당일치기는 1일", () => {
    expect(dayCount("2026-11-07", "2026-11-07")).toBe(1);
  });

  it("1박2일은 2일", () => {
    expect(dayCount("2026-11-07", "2026-11-08")).toBe(2);
  });

  it("월을 넘어가도 맞는다", () => {
    expect(dayCount("2026-10-30", "2026-11-02")).toBe(4);
  });

  it("윤년 2월을 넘어가도 맞는다", () => {
    expect(dayCount("2028-02-27", "2028-03-01")).toBe(4); // 2028은 윤년
  });

  it("종료일이 앞서면 던진다", () => {
    expect(() => dayCount("2026-11-08", "2026-11-07")).toThrow();
  });

  it("형식이 틀리면 던진다", () => {
    expect(() => dayCount("2026/11/07", "2026-11-08")).toThrow();
  });

  it("존재하지 않는 날짜면 던진다", () => {
    expect(() => dayCount("2026-02-31", "2026-03-01")).toThrow();
  });
});

describe("buildDaySkeleton", () => {
  it("Day1부터 날짜를 붙여 만든다", () => {
    expect(buildDaySkeleton("2026-11-07", "2026-11-09")).toEqual([
      { dayIndex: 1, date: "2026-11-07" },
      { dayIndex: 2, date: "2026-11-08" },
      { dayIndex: 3, date: "2026-11-09" },
    ]);
  });

  it("하루짜리(데이트)면 Day가 1개", () => {
    expect(buildDaySkeleton("2026-11-07", "2026-11-07")).toHaveLength(1);
  });

  it("한국 시간대에서도 날짜가 밀리지 않는다", () => {
    // UTC로 계산하지 않으면 UTC+9에서 하루씩 어긋난다
    const days = buildDaySkeleton("2026-12-31", "2027-01-01");
    expect(days.map((d) => d.date)).toEqual(["2026-12-31", "2027-01-01"]);
  });

  it("상한을 넘으면 던진다", () => {
    expect(() => buildDaySkeleton("2026-01-01", "2026-12-31")).toThrow();
  });

  it("상한 바로 아래는 통과한다", () => {
    const days = buildDaySkeleton("2026-11-01", "2026-11-30");
    expect(days).toHaveLength(MAX_TRIP_DAYS);
  });
});

describe("dateOfDay", () => {
  it("Day 번호로 날짜를 찾는다", () => {
    expect(dateOfDay("2026-11-07", "2026-11-09", 2)).toBe("2026-11-08");
  });

  it("범위를 벗어나면 null", () => {
    expect(dateOfDay("2026-11-07", "2026-11-09", 0)).toBeNull();
    expect(dateOfDay("2026-11-07", "2026-11-09", 4)).toBeNull();
  });
});
