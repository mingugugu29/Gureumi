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
  /** 말풍선 한 줄. 캐릭터가 하는 말이라 짧고 반말이다. `lines[0]` 과 같다. */
  line: string;
  /**
   * 이 기분에서 할 수 있는 말 전부(2026-11-13, 오너: "말의 종류가 더 많아졌으면").
   * 화면이 돌아가며 고른다. **정보가 담긴 말(우산·N일 남음 등)은 어느 줄에도 빠지지 않는다** —
   * 무슨 말을 고르든 쓸모가 같아야 해서다.
   */
  lines: string[];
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

/** 기분·말 묶음을 만든다. 첫 줄이 대표(line)다. */
function say(mood: CompanionMood, lines: string[], prop: StageProp): CompanionView {
  return { mood, line: lines[0], lines, prop };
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
    return say("delighted", ["오, 여기 좋다!", "여기 꼭 가자!", "찜! 좋은 데 골랐네.", "벌써 기대된다!"], prop);
  }

  // ② 다녀왔다 — 지난 여행에는 설렐 것도 비를 걱정할 것도 없다.
  if (daysSinceEnd != null && daysSinceEnd > 0) {
    return say(
      "afterglow",
      daysSinceEnd <= 7
        ? ["잘 다녀왔다. 또 가자.", "아직 여행 기분이야.", "사진 다시 보고 있었어.", "다음엔 어디 갈까?"]
        : ["그때 좋았는데.", "그 여행 또 생각난다.", "다음 여행은 언제야?", "추억은 여기 잘 있어."],
      prop,
    );
  }

  // ③ 여행 중.
  if (daysUntilStart != null && daysUntilStart < 0) {
    return say(
      "travelling",
      isWet(condition)
        ? ["비 와도 재밌다!", "우산 쓰고 다니자.", "실내 코스도 좋아!", "빗소리 좋다."]
        : condition === "clear"
          ? ["날 좋다. 많이 걷자.", "사진 많이 찍자!", "햇빛 최고다.", "물 꼭 챙겨 마셔."]
          : ["오늘도 잘 다니자.", "다음 장소 어디야?", "천천히 가도 돼.", "맛있는 거 먹자!"],
      prop,
    );
  }

  // ④ 비·눈 예보 — 설렘보다 먼저 말해 줘야 쓸모가 있다(우산은 미리 챙겨야 하니까).
  if (isWet(condition)) {
    return say(
      "rainy",
      condition === "snow"
        ? ["그날 눈 온대. 장갑도.", "그날 눈 온대. 미끄러우니 장갑 챙겨.", "눈 예보야. 장갑이랑 따뜻한 옷!"]
        : ["그날 비 온대. 우산 챙겨.", "비 예보야. 우산 잊지 마.", "그날 비 온대. 우산이랑 실내 코스도 생각해 둘까?"],
      prop,
    );
  }

  // ⑤ 코앞.
  if (daysUntilStart != null && daysUntilStart <= 1) {
    return say(
      "packing",
      daysUntilStart === 0
        ? ["오늘이다! 출발하자.", "오늘 출발! 두근두근.", "오늘이야! 충전기 챙겼어?"]
        : ["내일이야. 짐 다 쌌어?", "내일 출발! 일찍 자자.", "내일이야. 신분증 챙겼지?"],
      prop,
    );
  }

  // ⑥ 설렘 구간.
  if (daysUntilStart != null && daysUntilStart <= 7) {
    const n = daysUntilStart;
    return say(
      "excited",
      [`${n}일 남았다. 설렌다.`, `${n}일만 기다리면 돼!`, `${n}일 남았어. 뭐 먹을지 정했어?`, `D-${n}. 날씨도 봐 두자.`],
      prop,
    );
  }

  // ⑦ 아직 아무것도 안 담았다 — 할 일을 알려 주는 게 낫다.
  if (stopCount === 0) {
    return say("curious", ["어디부터 가 볼까?", "맛집부터 찾아볼까?", "가고 싶은 곳 하나 담아 줘!", "검색해서 담아 보자."], prop);
  }

  // ⑧ 맑은데 여행은 멀다 — 졸게 두기 아깝다. (2026-11-05)
  //    맑음을 **여기까지 내려** 둔 이유: 선글라스는 급한 정보가 아니다.
  //    "내일이야, 짐 다 쌌어?" 를 밀어내면서까지 할 말은 아니라서 ⑤⑥ 뒤에 선다.
  //    (비가 ④ 인 것과 대비된다 — 우산은 미리 챙겨야 쓸모가 있다.)
  if (condition === "clear") {
    return say("sunny", ["날씨 좋다. 어디든 가고 싶네.", "햇빛 좋다. 산책 가고 싶어.", "이런 날 여행 가면 딱인데.", "선글라스 잘 어울리지?"], prop);
  }

  // ⑨ 그 외 — 여행은 멀고 일정은 있다.
  return say(
    "sleepy",
    daysUntilStart == null
      ? ["천천히 골라도 돼.", "생각나면 하나씩 담자.", "급할 거 없어.", "음… 졸리다."]
      : [`${daysUntilStart}일 남았네. 조금 잘게…`, `${daysUntilStart}일 남았어. 꿈에서 미리 가 볼게.`, `${daysUntilStart}일 남았네. 천천히 짜자.`],
    prop,
  );
}

/**
 * 쓰다듬었을 때 하는 말. 누를 때마다 다음 줄로 넘어간다.
 * 기분과 상관없는 반응이라 따로 둔다.
 */
export const POKE_LINES = [
  "헤헤, 간지러워",
  "또 만져? 좋아!",
  "말랑말랑하지?",
  "으쌰! 기운 난다.",
  "나 여기 있어!",
  "같이 가는 거지?",
] as const;

/** 목록에서 n 번째 말(넘치면 처음으로 돈다). 음수·소수도 안전하다. */
export function pickLine(lines: readonly string[], n: number): string {
  if (lines.length === 0) return "";
  const i = ((Math.floor(n) % lines.length) + lines.length) % lines.length;
  return lines[i];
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
