import { describe, expect, it } from "vitest";
import { isInKoreaGrid, toKmaGrid } from "@/modules/weather/grid";
import {
  latestBase,
  summarizeForecast,
  toCondition,
  toIsoDate,
  toKmaDate,
  type VilageFcstItem,
} from "@/modules/weather/kma";

describe("toKmaGrid", () => {
  it("서울시청 → nx=60, ny=127 (기상청 공표값)", () => {
    // 이 한 건이 맞으면 투영식 전체가 맞다(상수·공식이 하나라도 틀리면 어긋남)
    expect(toKmaGrid(37.5665, 126.978)).toEqual({ nx: 60, ny: 127 });
  });

  it("항상 정수 격자를 돌려준다", () => {
    const g = toKmaGrid(35.8242, 127.148);
    expect(Number.isInteger(g.nx)).toBe(true);
    expect(Number.isInteger(g.ny)).toBe(true);
  });

  it("남쪽으로 갈수록 ny가 작아진다", () => {
    const seoul = toKmaGrid(37.5665, 126.978);
    const busan = toKmaGrid(35.1796, 129.0756);
    expect(busan.ny).toBeLessThan(seoul.ny);
  });

  it("동쪽으로 갈수록 nx가 커진다", () => {
    const incheon = toKmaGrid(37.4563, 126.7052);
    const gangneung = toKmaGrid(37.7519, 128.8761);
    expect(gangneung.nx).toBeGreaterThan(incheon.nx);
  });

  it("국내는 격자 범위 안, 해외는 밖", () => {
    expect(isInKoreaGrid(toKmaGrid(37.5665, 126.978))).toBe(true);
    expect(isInKoreaGrid(toKmaGrid(48.8566, 2.3522))).toBe(false); // 파리
  });
});

describe("날짜 변환", () => {
  it("YYYYMMDD ↔ YYYY-MM-DD", () => {
    expect(toIsoDate("20261107")).toBe("2026-11-07");
    expect(toKmaDate("2026-11-07")).toBe("20261107");
  });
});

describe("latestBase", () => {
  it("14시 30분이면 1400 발표", () => {
    expect(latestBase(new Date(2026, 10, 7, 14, 30))).toEqual({
      baseDate: "20261107",
      baseTime: "1400",
    });
  });

  it("발표 직후 10분은 이전 발표를 쓴다(자료 지연)", () => {
    expect(latestBase(new Date(2026, 10, 7, 14, 5)).baseTime).toBe("1100");
  });

  it("새벽 1시면 전날 2300 발표", () => {
    expect(latestBase(new Date(2026, 10, 7, 1, 0))).toEqual({
      baseDate: "20261106",
      baseTime: "2300",
    });
  });
});

describe("toCondition", () => {
  it("비가 오면 하늘상태보다 비가 우선", () => {
    expect(toCondition(1, 1)).toBe("rain");
    expect(toCondition(4, 1)).toBe("shower");
    expect(toCondition(3, 4)).toBe("snow");
  });

  it("강수 없으면 하늘상태를 본다", () => {
    expect(toCondition(0, 1)).toBe("clear");
    expect(toCondition(0, 3)).toBe("partly");
    expect(toCondition(0, 4)).toBe("cloudy");
  });
});

function item(
  category: string,
  fcstTime: string,
  fcstValue: string,
  fcstDate = "20261107",
): VilageFcstItem {
  return { category, fcstDate, fcstTime, fcstValue };
}

describe("summarizeForecast", () => {
  it("한낮 값으로 그날 날씨를 정한다", () => {
    const [day] = summarizeForecast(
      [
        item("PTY", "0600", "0"),
        item("SKY", "0600", "1"),
        item("PTY", "1400", "1"), // 한낮에 비
        item("SKY", "1400", "4"),
      ],
      ["2026-11-07"],
    );
    expect(day.available).toBe(true);
    expect(day.condition).toBe("rain");
  });

  it("공식 최저·최고기온(TMN/TMX)을 쓴다", () => {
    const [day] = summarizeForecast(
      [
        item("TMN", "0600", "3"),
        item("TMX", "1500", "14"),
        item("TMP", "1400", "13"),
        item("PTY", "1400", "0"),
        item("SKY", "1400", "1"),
      ],
      ["2026-11-07"],
    );
    expect(day.tempMin).toBe(3);
    expect(day.tempMax).toBe(14);
  });

  it("TMN/TMX가 없으면 시간별 기온으로 대신한다", () => {
    const [day] = summarizeForecast(
      [
        item("TMP", "0900", "7"),
        item("TMP", "1400", "15"),
        item("PTY", "1400", "0"),
        item("SKY", "1400", "1"),
      ],
      ["2026-11-07"],
    );
    expect(day.tempMin).toBe(7);
    expect(day.tempMax).toBe(15);
  });

  it("강수확률은 그날 최대값", () => {
    const [day] = summarizeForecast(
      [
        item("POP", "0900", "20"),
        item("POP", "1400", "70"),
        item("POP", "1800", "40"),
        item("PTY", "1400", "0"),
        item("SKY", "1400", "4"),
      ],
      ["2026-11-07"],
    );
    expect(day.pop).toBe(70);
  });

  it("예보에 없는 날은 available=false로 솔직히 비운다", () => {
    const days = summarizeForecast(
      [item("PTY", "1400", "0"), item("SKY", "1400", "1")],
      ["2026-11-07", "2026-12-25"],
    );
    expect(days[0].available).toBe(true);
    expect(days[1].available).toBe(false);
    expect(days[1].condition).toBeNull();
    expect(days[1].tempMax).toBeNull();
  });

  it("요청한 날짜 순서를 그대로 지킨다", () => {
    const days = summarizeForecast([], ["2026-11-09", "2026-11-07"]);
    expect(days.map((d) => d.date)).toEqual(["2026-11-09", "2026-11-07"]);
  });
});
