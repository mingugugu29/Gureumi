import { describe, expect, it } from "vitest";
import {
  POKE_LINES,
  companionView,
  pickLine,
  dayDiff,
  todayLocal,
  type CompanionInput,
} from "@/modules/companion/mood";

const base: CompanionInput = {
  daysUntilStart: 20,
  daysSinceEnd: null,
  condition: "clear",
  stopCount: 3,
  justAdded: false,
};

describe("companionView — 우선순위", () => {
  it("방금 담은 반응이 모든 것을 이긴다", () => {
    const v = companionView({ ...base, justAdded: true, condition: "rain", daysUntilStart: 0 });
    expect(v.mood).toBe("delighted");
  });

  it("다녀온 여행에는 설레지 않는다", () => {
    const v = companionView({ ...base, daysUntilStart: -10, daysSinceEnd: 3, condition: "rain" });
    expect(v.mood).toBe("afterglow");
  });

  it("여행 중이면 날씨와 함께 다닌다", () => {
    const v = companionView({ ...base, daysUntilStart: -1, condition: "rain" });
    expect(v.mood).toBe("travelling");
    expect(v.prop).toBe("umbrella");
  });

  it("비 예보는 설렘보다 먼저 말한다 — 우산은 미리 챙겨야 하므로", () => {
    const v = companionView({ ...base, daysUntilStart: 3, condition: "rain" });
    expect(v.mood).toBe("rainy");
    expect(v.prop).toBe("umbrella");
    expect(v.line).toContain("우산");
  });

  it("눈이면 장갑을 말한다", () => {
    expect(companionView({ ...base, daysUntilStart: 2, condition: "snow" }).line).toContain("장갑");
  });

  it("내일·오늘은 짐을 싼다", () => {
    expect(companionView({ ...base, daysUntilStart: 1 }).mood).toBe("packing");
    expect(companionView({ ...base, daysUntilStart: 0 }).line).toContain("오늘");
  });

  it("일주일 안이면 남은 날을 센다", () => {
    const v = companionView({ ...base, daysUntilStart: 5 });
    expect(v.mood).toBe("excited");
    expect(v.line).toContain("5일");
  });

  it("담은 곳이 없으면 할 일을 알려 준다", () => {
    expect(companionView({ ...base, stopCount: 0 }).mood).toBe("curious");
  });

  it("여행이 멀고 날이 맑으면 졸지 않는다 — 나가고 싶어 한다", () => {
    expect(companionView({ ...base, condition: "clear" }).mood).toBe("sunny");
  });

  it("여행이 멀고 날씨도 심심하면 잔다", () => {
    expect(companionView({ ...base, condition: "cloudy" }).mood).toBe("sleepy");
    expect(companionView({ ...base, condition: null }).mood).toBe("sleepy");
  });

  it("날짜를 모르면 날짜로 판단하지 않는다", () => {
    const v = companionView({
      ...base,
      daysUntilStart: null,
      daysSinceEnd: null,
      condition: null,
    });
    expect(v.mood).toBe("sleepy");
    expect(v.line).not.toContain("일 남았");
  });

  it("시들지 않는다 — 방치를 벌하는 기분은 없다", () => {
    // 어떤 입력에도 '시듦/배고픔' 류 상태가 나오지 않아야 한다(설계 전제, 모듈 주석 참고).
    const moods = new Set<string>();
    for (const d of [null, -30, -1, 0, 1, 5, 30, 300]) {
      for (const c of ["clear", "rain", "snow", null] as const) {
        moods.add(companionView({ ...base, daysUntilStart: d, condition: c }).mood);
      }
    }
    expect([...moods].every((m) => !/hungry|sick|dead|neglect/.test(m))).toBe(true);
  });
});

/**
 * 2026-11-05 — 소품을 기분에서 **떼어낸** 규칙. (stage.ts `propFor`)
 *   기분 자리는 날짜가 자주 이기는데 소품은 날짜와 싸울 이유가 없다.
 *   *내일 출발인데 맑은 날* 같은 조합이 표현되는지가 핵심이다.
 */
describe("companionView — 소품은 날씨만 본다", () => {
  it("기분이 무엇이든 맑으면 선글라스다", () => {
    const sunny = { ...base, condition: "clear" as const };
    expect(companionView({ ...sunny, justAdded: true }).prop).toBe("sunglasses");
    expect(companionView({ ...sunny, daysUntilStart: 1 }).prop).toBe("sunglasses");
    expect(companionView({ ...sunny, daysUntilStart: 5 }).prop).toBe("sunglasses");
    expect(companionView({ ...sunny, stopCount: 0 }).prop).toBe("sunglasses");
  });

  it("내일 출발인데 맑은 날 — 기분은 짐 싸기, 소품은 선글라스", () => {
    const v = companionView({ ...base, daysUntilStart: 1, condition: "clear" });
    expect(v.mood).toBe("packing");
    expect(v.prop).toBe("sunglasses");
  });

  it("눈에는 우산이 아니라 목도리다 — 피하는 것보다 추운 게 먼저다", () => {
    expect(companionView({ ...base, daysUntilStart: 2, condition: "snow" }).prop).toBe(
      "scarf",
    );
  });

  it("날씨를 모르면 아무것도 걸치지 않는다", () => {
    expect(companionView({ ...base, condition: null }).prop).toBe("none");
    expect(companionView({ ...base, condition: "cloudy" }).prop).toBe("none");
  });
});

describe("dayDiff", () => {
  it("미래면 양수, 과거면 음수", () => {
    expect(dayDiff("2026-11-03", "2026-11-08")).toBe(5);
    expect(dayDiff("2026-11-08", "2026-11-03")).toBe(-5);
    expect(dayDiff("2026-11-03", "2026-11-03")).toBe(0);
  });

  it("달·해를 넘어도 맞는다", () => {
    expect(dayDiff("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("형식이 아니면 null", () => {
    expect(dayDiff("2026/11/03", "2026-11-08")).toBeNull();
    expect(dayDiff("", "2026-11-08")).toBeNull();
  });
});

describe("todayLocal", () => {
  it("보는 사람의 시간대 기준이다 — UTC로 밀리지 않는다", () => {
    // 한국 새벽 2시: UTC로는 전날이다. 로컬 기준이면 그날이어야 한다.
    const kstEarlyMorning = new Date(2026, 10, 3, 2, 0, 0); // 2026-11-03 02:00 로컬
    expect(todayLocal(kstEarlyMorning)).toBe("2026-11-03");
  });

  it("한 자리 월·일을 0으로 채운다", () => {
    expect(todayLocal(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});

describe("companionView — 말 종류 (2026-11-13)", () => {
  it("기분마다 말이 여러 개다", () => {
    const inputs: CompanionInput[] = [
      { ...base, justAdded: true },
      { ...base, daysUntilStart: -10, daysSinceEnd: 3 },
      { ...base, daysUntilStart: -1 },
      { ...base, daysUntilStart: 3, condition: "rain" },
      { ...base, daysUntilStart: 0 },
      { ...base, daysUntilStart: 5 },
      { ...base, stopCount: 0, condition: null },
      { ...base, condition: "clear" },
      { ...base, condition: null },
    ];
    for (const input of inputs) {
      const v = companionView(input);
      expect(v.lines.length).toBeGreaterThanOrEqual(3);
      expect(v.line).toBe(v.lines[0]);
      expect(new Set(v.lines).size).toBe(v.lines.length);
    }
  });

  it("정보가 담긴 말은 어느 줄을 골라도 빠지지 않는다", () => {
    expect(companionView({ ...base, daysUntilStart: 3, condition: "rain" }).lines.every((l) => l.includes("우산"))).toBe(true);
    expect(companionView({ ...base, daysUntilStart: 3, condition: "snow" }).lines.every((l) => l.includes("장갑"))).toBe(true);
    expect(companionView({ ...base, daysUntilStart: 5 }).lines.every((l) => l.includes("5"))).toBe(true);
    expect(companionView({ ...base, daysUntilStart: 0 }).lines.every((l) => l.includes("오늘"))).toBe(true);
    expect(companionView({ ...base, daysUntilStart: 1 }).lines.every((l) => l.includes("내일"))).toBe(true);
  });

  it("pickLine 은 넘치거나 음수여도 목록 안에서 고른다", () => {
    const lines = ["a", "b", "c"];
    expect(pickLine(lines, 0)).toBe("a");
    expect(pickLine(lines, 4)).toBe("b");
    expect(pickLine(lines, -1)).toBe("c");
    expect(pickLine([], 3)).toBe("");
    expect(POKE_LINES.length).toBeGreaterThanOrEqual(5);
  });
});

describe("slimeSvgMarkup — 씹는 입 (2026-11-13)", () => {
  it("draws a chewing mouth and happy eyes only while eating", async () => {
    const { slimeSvgMarkup } = await import("@/modules/companion/slime");
    const eating = slimeSvgMarkup({ mood: "sleepy", chewing: true });
    expect(eating).toContain('class="slime-chew"');
    expect(eating).toContain("M22 37q4-4 8 0"); // ^^ 눈
    expect(slimeSvgMarkup({ mood: "sleepy" })).not.toContain("slime-chew");
  });
});
