// [동행] 캐릭터가 지금 어떤 기분인지. (G1 — 게임화 1차 시험)
// 순수함수 — 단위 테스트 대상. 그림은 컴포넌트가 그리고, **무엇을 그릴지는 여기서만 정한다.**
//
// 설계 전제 (오너와 합의한 것, 2026-11-03)
//   이 캐릭터는 **다마고치가 아니다.** 돌보지 않으면 시드는 장치를 일부러 넣지 않았다 —
//   여행은 1년에 몇 번인데 매일 시들 기회를 주면, 사용자는 미안해서 앱을 안 연다.
//   대신 **여행이 다가오면 설레고, 날씨를 같이 맞고, 다녀오면 뭔가 남는다.**
//   즉 성장 재료가 "매일 접속"이 아니라 "여행 경험"이다.
import type { WeatherCondition } from "@/types";
import { propFor, type StageProp } from "./stage";

export type CompanionMood =
  /** 여행이 한참 남았다. 자는 중. */
  | "sleepy"
  /** 날짜는 잡혔는데 아직 담은 곳이 없다. */
  | "curious"
  /** 출발이 가까워 설렌다. */
  | "excited"
  /** 내일이거나 오늘이다. 짐을 쌌다. */
  | "packing"
  /** 여행 중. */
  | "travelling"
  /** 다녀왔다. */
  | "afterglow"
  /** 그날 비·눈 예보. 우산을 꺼냈다. */
  | "rainy"
  /** 날이 좋다. 여행은 아직 멀지만 나가고 싶다. (2026-11-05) */
  | "sunny"
  /** 방금 장소를 담았다(짧게 지나가는 반응). */
  | "delighted";

export interface CompanionView {
  mood: CompanionMood;
  /** 말풍선 한 줄. 캐릭터가 하는 말이라 짧고 반말이다. */
  line: string;
  /**
   * 걸친 것. **기분이 아니라 날씨가 정한다**(`stage.ts` 의 `propFor`).
   *
   * 2026-11-05 이전에는 `"none" | "umbrella"` 뿐이었고 기분과 함께 묶여 있었다.
   *   그러면 *내일 출발인데 맑은 날* 같은 조합이 표현되지 않는다 — 기분 자리는
   *   날짜가 이기는데, 소품은 날짜와 싸울 이유가 없다. 그래서 떼어 놨다.
   */
  prop: StageProp;
}

export interface CompanionInput {
  /**
   * 출발까지 남은 날. 0이면 오늘 출발, 음수면 이미 떠났다.
   * 날짜를 모르면 null — 그때는 기분을 날짜로 판단하지 않는다.
   */
  daysUntilStart: number | null;
  /** 여행이 끝난 뒤 지난 날. 아직 안 끝났으면 null. */
  daysSinceEnd: number | null;
  /** 지금 보고 있는 날의 날씨. 모르면 null. */
  condition: WeatherCondition | null;
  /** 담은 곳 수(여행 전체). */
  stopCount: number;
  /** 방금 장소를 담았는가. 짧게 지나가는 반응이라 다른 모든 기분을 이긴다. */
  justAdded: boolean;
}

/** 비·눈 계열인가. 우산을 꺼낼 날씨. */
function isWet(c: WeatherCondition | null): boolean {
  return c === "rain" || c === "shower" || c === "sleet" || c === "snow";
}

/**
 * 기분 하나를 고른다. **우선순위가 곧 규칙이다** —
 * 여러 조건이 겹칠 때 무엇을 보여줄지가 이 순서에 다 들어 있다.
 *
 * ⚠️ 돌려주는 `prop`(소품)은 이 우선순위를 **타지 않는다.** 날씨만 보고 따로 정한다 —
 *   이유는 `CompanionView.prop` 주석에 있다.
 */
export function companionView(input: CompanionInput): CompanionView {
  const { daysUntilStart, daysSinceEnd, condition, stopCount, justAdded } = input;

  // 소품은 **이 우선순위 싸움에 끼지 않는다.** 날씨만 보고 한 번에 정한다(§ CompanionView.prop).
  //   아래 분기들은 "무슨 기분으로 무슨 말을 하나"만 고른다.
  const prop = propFor(condition);

  // ① 방금 담았다 — 사용자가 **방금 한 행동**에 대한 반응이 제일 먼저다.
  if (justAdded) {
    return { mood: "delighted", line: "오, 여기 좋다!", prop };
  }

  // ② 다녀왔다 — 지난 여행에는 설렐 것도 비를 걱정할 것도 없다.
  if (daysSinceEnd != null && daysSinceEnd > 0) {
    return {
      mood: "afterglow",
      line: daysSinceEnd <= 7 ? "잘 다녀왔다. 또 가자." : "그때 좋았는데.",
      prop,
    };
  }

  // ③ 여행 중.
  if (daysUntilStart != null && daysUntilStart < 0) {
    return {
      mood: "travelling",
      line: isWet(condition)
        ? "비 와도 재밌다!"
        : condition === "clear"
          ? "날 좋다. 많이 걷자."
          : "오늘도 잘 다니자.",
      prop,
    };
  }

  // ④ 비·눈 예보 — 설렘보다 먼저 말해 줘야 쓸모가 있다(우산은 미리 챙겨야 하니까).
  if (isWet(condition)) {
    return {
      mood: "rainy",
      line: condition === "snow" ? "그날 눈 온대. 장갑도." : "그날 비 온대. 우산 챙겨.",
      prop,
    };
  }

  // ⑤ 코앞.
  if (daysUntilStart != null && daysUntilStart <= 1) {
    return {
      mood: "packing",
      line: daysUntilStart === 0 ? "오늘이다! 출발하자." : "내일이야. 짐 다 쌌어?",
      prop,
    };
  }

  // ⑥ 설렘 구간.
  if (daysUntilStart != null && daysUntilStart <= 7) {
    return { mood: "excited", line: `${daysUntilStart}일 남았다. 설렌다.`, prop };
  }

  // ⑦ 아직 아무것도 안 담았다 — 할 일을 알려 주는 게 낫다.
  if (stopCount === 0) {
    return { mood: "curious", line: "어디부터 가 볼까?", prop };
  }

  // ⑧ 맑은데 여행은 멀다 — 졸게 두기 아깝다. (2026-11-05)
  //    맑음을 **여기까지 내려** 둔 이유: 선글라스는 급한 정보가 아니다.
  //    "내일이야, 짐 다 쌌어?" 를 밀어내면서까지 할 말은 아니라서 ⑤⑥ 뒤에 선다.
  //    (비가 ④ 인 것과 대비된다 — 우산은 미리 챙겨야 쓸모가 있다.)
  if (condition === "clear") {
    return { mood: "sunny", line: "날씨 좋다. 어디든 가고 싶네.", prop };
  }

  // ⑨ 그 외 — 여행은 멀고 일정은 있다.
  return {
    mood: "sleepy",
    line:
      daysUntilStart == null
        ? "천천히 골라도 돼."
        : `${daysUntilStart}일 남았네. 조금 잘게…`,
    prop,
  };
}

const MS_PER_DAY = 86_400_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `YYYY-MM-DD` 두 날짜의 차이(일). from이 미래면 양수.
 * UTC로만 계산한다 — 로컬 타임존으로 Date를 만들면 자정 근처에서 하루가 밀린다
 * (한국은 UTC+9, `modules/trip/schedule.ts` 와 같은 이유).
 */
export function dayDiff(from: string, to: string): number | null {
  if (!DATE_PATTERN.test(from) || !DATE_PATTERN.test(to)) return null;
  const ms = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((ms(to) - ms(from)) / MS_PER_DAY);
}

/**
 * 오늘 날짜(`YYYY-MM-DD`)를 **보는 사람의 시간대로** 돌려준다.
 * `toISOString()` 을 쓰면 한국 아침 9시 전에는 어제가 나온다 — 그래서 직접 조립한다.
 */
export function todayLocal(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
