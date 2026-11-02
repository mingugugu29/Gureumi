import { describe, expect, it } from "vitest";
import {
  addDays,
  conditionFromWmo,
  openMeteoRange,
  openMeteoUrl,
  todayKst,
  summarizeOpenMeteo,
  type OpenMeteoDaily,
} from "@/modules/weather/openMeteo";

describe("conditionFromWmo", () => {
  it("맑음 계열", () => {
    expect(conditionFromWmo(0)).toBe("clear");
    expect(conditionFromWmo(1)).toBe("clear");
    expect(conditionFromWmo(2)).toBe("partly");
    expect(conditionFromWmo(3)).toBe("cloudy");
  });

  it("안개는 흐림으로 — 하늘이 안 보이는 건 같다", () => {
    expect(conditionFromWmo(45)).toBe("cloudy");
    expect(conditionFromWmo(48)).toBe("cloudy");
  });

  it("비 계열", () => {
    expect(conditionFromWmo(51)).toBe("rain"); // 이슬비
    expect(conditionFromWmo(61)).toBe("rain");
    expect(conditionFromWmo(65)).toBe("rain");
  });

  it("어는 비·어는 이슬비는 진눈깨비로 — 비와 눈 사이다", () => {
    expect(conditionFromWmo(56)).toBe("sleet");
    expect(conditionFromWmo(57)).toBe("sleet");
    expect(conditionFromWmo(66)).toBe("sleet");
    expect(conditionFromWmo(67)).toBe("sleet");
  });

  it("눈 계열", () => {
    expect(conditionFromWmo(71)).toBe("snow");
    expect(conditionFromWmo(75)).toBe("snow");
    expect(conditionFromWmo(77)).toBe("snow"); // 싸락눈
    expect(conditionFromWmo(85)).toBe("snow"); // 소낙눈
  });

  it("소나기·뇌우는 소나기로", () => {
    expect(conditionFromWmo(80)).toBe("shower");
    expect(conditionFromWmo(82)).toBe("shower");
    expect(conditionFromWmo(95)).toBe("shower");
    expect(conditionFromWmo(99)).toBe("shower");
  });

  it("모르는 코드는 null — 맑음으로 때우지 않는다", () => {
    expect(conditionFromWmo(4)).toBeNull();
    expect(conditionFromWmo(-1)).toBeNull();
    expect(conditionFromWmo(123)).toBeNull();
  });
});

describe("summarizeOpenMeteo", () => {
  const daily: OpenMeteoDaily = {
    time: ["2026-11-07", "2026-11-08"],
    weather_code: [1, 3],
    temperature_2m_max: [7.9, 8.8],
    temperature_2m_min: [-0.8, 0],
    precipitation_probability_max: [0, 9],
  };

  it("요청한 날짜 순서대로, 같은 개수를 돌려준다", () => {
    const out = summarizeOpenMeteo(daily, ["2026-11-08", "2026-11-07"]);
    expect(out.map((d) => d.date)).toEqual(["2026-11-08", "2026-11-07"]);
  });

  it("값을 그대로 옮긴다", () => {
    const [day] = summarizeOpenMeteo(daily, ["2026-11-07"]);
    expect(day).toEqual({
      date: "2026-11-07",
      available: true,
      condition: "clear",
      tempMin: -0.8,
      tempMax: 7.9,
      pop: 0,
    });
  });

  it("0도·0%를 '값 없음'으로 떨구지 않는다", () => {
    const [day] = summarizeOpenMeteo(daily, ["2026-11-08"]);
    expect(day.tempMin).toBe(0);
    expect(day.pop).toBe(9);
    expect(day.available).toBe(true);
  });

  it("응답에 없는 날짜는 available:false — 지어내지 않는다", () => {
    const [day] = summarizeOpenMeteo(daily, ["2027-01-01"]);
    expect(day).toMatchObject({ available: false, condition: null, tempMax: null });
  });

  it("날짜 칸은 있는데 값이 전부 비면 available:false", () => {
    const empty: OpenMeteoDaily = {
      time: ["2026-11-07"],
      weather_code: [null],
      temperature_2m_max: [null],
      temperature_2m_min: [null],
      precipitation_probability_max: [null],
    };
    expect(summarizeOpenMeteo(empty, ["2026-11-07"])[0].available).toBe(false);
  });

  it("daily 가 통째로 없어도 터지지 않는다", () => {
    expect(summarizeOpenMeteo(undefined, ["2026-11-07"])[0].available).toBe(false);
    expect(summarizeOpenMeteo(null, ["2026-11-07"])).toHaveLength(1);
  });
});

describe("openMeteoRange — 창 밖 날짜 잘라내기", () => {
  const today = "2026-10-30";

  it("창 안의 날짜만 남겨 범위를 만든다", () => {
    expect(openMeteoRange(["2026-10-30", "2026-11-01"], today)).toEqual({
      start: "2026-10-30",
      end: "2026-11-01",
    });
  });

  it("🚨 창 밖 날짜 하나가 전체를 날리지 않게 — 그것만 잘라낸다", () => {
    // 이 한 줄이 실제 버그였다: 11-19 가 섞이면 Open-Meteo 가 요청 전체를 400 으로 거절해
    // 창 안에 있던 10-30·11-01 날씨까지 같이 사라졌다.
    expect(
      openMeteoRange(["2026-10-30", "2026-11-01", "2026-11-19"], today),
    ).toEqual({ start: "2026-10-30", end: "2026-11-01" });
  });

  it("마지막 날(오늘+15)은 포함한다", () => {
    const last = "2026-11-14";
    expect(openMeteoRange([last], today)).toEqual({ start: last, end: last });
  });

  it("그 하루 뒤는 포함하지 않는다", () => {
    expect(openMeteoRange(["2026-11-15"], today)).toBeNull();
  });

  it("전부 창 밖이면 null — 부르지 말라는 뜻", () => {
    expect(openMeteoRange(["2027-01-01", "2027-01-02"], today)).toBeNull();
  });

  it("너무 먼 과거도 잘라낸다", () => {
    expect(openMeteoRange(["2020-01-01"], today)).toBeNull();
  });

  it("날짜 순서가 뒤섞여 들어와도 범위는 올바르다", () => {
    expect(
      openMeteoRange(["2026-11-01", "2026-10-30", "2026-10-31"], today),
    ).toEqual({ start: "2026-10-30", end: "2026-11-01" });
  });
});

describe("addDays / todayKst", () => {
  it("월을 넘어간다", () => {
    expect(addDays("2026-10-30", 3)).toBe("2026-11-02");
  });

  it("뒤로도 간다", () => {
    expect(addDays("2026-11-02", -3)).toBe("2026-10-30");
  });

  it("UTC로 계산한다 — 로컬 시간으로 하면 한국에서 하루가 밀린다", () => {
    // 한국 23시(= UTC 14시)에 더해도 결과가 날짜 경계에 휘둘리면 안 된다
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("한국 기준 날짜를 돌려준다 — UTC 자정 직전은 한국에선 이미 다음 날", () => {
    // 2026-10-30 23:00 UTC → 한국은 2026-10-31 08:00
    expect(todayKst(new Date("2026-10-30T23:00:00Z"))).toBe("2026-10-31");
  });
});

describe("openMeteoUrl", () => {
  const range = { start: "2026-11-07", end: "2026-11-09" };

  it("키가 들어가지 않는다 — 이 함수의 요점", () => {
    const url = openMeteoUrl(35.815, 127.153, range);
    expect(url).not.toMatch(/key|authKey|serviceKey|apikey/i);
  });

  it("받은 범위를 그대로 싣는다", () => {
    const url = openMeteoUrl(35.815, 127.153, range);
    expect(url).toContain("start_date=2026-11-07");
    expect(url).toContain("end_date=2026-11-09");
  });

  it("한국 시간대로 요청한다 — UTC로 받으면 하루가 밀린다", () => {
    expect(openMeteoUrl(35.815, 127.153, range)).toContain(
      "timezone=Asia%2FSeoul",
    );
  });
});
