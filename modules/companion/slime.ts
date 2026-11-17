// [동행] 구르미의 **몸** — 슬라임 한 마리를 SVG 문자열로 그린다. (2026-11-04 오너 지시)
//
// 왜 컴포넌트가 아니라 문자열인가
//   같은 캐릭터가 **두 군데**에 선다: ① 편집기 카드 안(React) ② 지도의 "내 위치"
//   마커 안(React 밖 — Google Maps 의 AdvancedMarkerElement 는 생 DOM 을 요구한다).
//   JSX 로 그리면 ②에서 못 쓰고, 그렇다고 지도용으로 한 번 더 그리면 **같은 캐릭터가
//   두 모양**이 된다. 머리 위 별 하나 옮기는 데 두 파일을 고쳐야 하는 건 시간문제다.
//   그래서 그림은 여기 하나, 쓰는 쪽은 둘이다.
//
// 색을 Tailwind 클래스로 안 쓰고 `style="fill:rgb(var(--…))"` 로 쓰는 이유
//   ②는 React 밖에서 `innerHTML` 로 꽂히는데, Tailwind 는 소스에 글자로 보이는 클래스만
//   빌드에 넣는다. 클래스명을 문자열로 조립하면 빌드에서 빠져 **색이 통째로 없는 캐릭터**가
//   지도에 선다. CSS 변수는 그런 사정이 없고, 다크 모드도 그대로 따라온다.
import type { CompanionMood } from "./mood";
import type { StageProp } from "./stage";
import { DEFAULT_GURUMI, colorById, type GurumiStyle } from "./gurumiStyle";

/** 슬라임을 그릴 때 받는 것. 전부 선택이고, 기본값이 "평소의 구르미"다. */
export interface SlimeOptions {
  mood?: CompanionMood;
  /**
   * 걸친 것. 날씨가 정한다(`stage.ts` 의 `propFor`).
   * 비·진눈깨비 → 우산 / 맑음 → 선글라스 / 눈 → 목도리.
   */
  prop?: StageProp;
  /** 머리 위 별. 지도 마커처럼 작게 들어갈 때는 끈다(별만 보이고 몸이 안 보인다). */
  star?: boolean;
  /** `aria-hidden` 을 붙일지. 장식이면 true(기본). */
  decorative?: boolean;
  /** svg 요소에 붙일 class. */
  className?: string;
  /**
   * 오물오물 씹는 중(간식 먹기, 2026-11-13). 입이 동그랗게 열렸다 닫히고 눈은 ^^ 가 된다.
   * 움직임은 무대(GurumiStage)의 CSS 가 `.slime-chew` 에 건다 — 움직임 줄이기 설정을 따르려고.
   */
  chewing?: boolean;
  /** 일행마다 다른 모양·색(2026-11-13). 없으면 원래 구르미(포도색 젤리). */
  style?: GurumiStyle;
  /**
   * 그라데이션 id 에 붙일 이 그림만의 꼬리표(2026-11-17). 영문·숫자·-·_ 만 남긴다.
   * 같은 id 의 그라데이션이 **숨긴 영역(display:none — 다른 탭)** 에 먼저 있으면 브라우저가 그 정의를 못 써서
   *   구르미가 하얗게 칠해졌다(오너: "일행의 구르미들이 잘 안 보여"). 그림마다 다른 id 를 쓴다.
   */
  uid?: string;
}

/**
 * 몸통 윤곽 — 슬라임.
 *
 * 모양 규칙: **위는 둥근 돔, 아래는 바닥에 퍼진다.** 구름(전 버전)과 갈리는 지점이
 *   바로 이 바닥이다. 구름은 아래도 둥글어서 공중에 뜬 것처럼 보이고, 슬라임은
 *   바닥에 눌려 있어야 "젤리 덩어리"로 읽힌다. 그래서 아래쪽은 곡률을 거의 없앴다.
 *
 * 좌우로 흘러내린 자락(`q` 두 번)은 일부러 **비대칭**이다 — 좌우가 같으면
 *   도형이지 생물이 아니다.
 */
export const BODY_PATH =
  "M32 12c13.5 0 23 14.5 23 27.5 0 3.2-1.6 5.3-4.6 6.4-2.3.9-3.8 1.6-3.8 3.1 0 1.3.6 2.2.6 3.2 0 1.6-1.6 2.3-4.2 2.3H20.9c-2.9 0-4.6-.8-4.6-2.5 0-1.1.6-1.9.6-3 0-1.5-1.5-2.2-3.8-3.1C10.1 44.8 9 42.7 9 39.5 9 26.5 18.5 12 32 12z";

/** 바닥에 퍼진 자락 — 모든 모양이 같이 쓴다. 오른쪽 옆구리(55,39.5)에서 시작해 왼쪽(9,39.5)으로 끝난다. */
const SKIRT =
  "c0 3.2-1.6 5.3-4.6 6.4-2.3.9-3.8 1.6-3.8 3.1 0 1.3.6 2.2.6 3.2 0 1.6-1.6 2.3-4.2 2.3H20.9c-2.9 0-4.6-.8-4.6-2.5 0-1.1.6-1.9.6-3 0-1.5-1.5-2.2-3.8-3.1C10.1 44.8 9 42.7 9 39.5";

/** 모양별 몸통 윤곽. jelly 는 원래 구르미 그대로다. */
const BODY_BY_SHAPE: Record<string, string> = {
  jelly: BODY_PATH,
  // 물방울 — 정수리가 뾰족하다
  drop: `M32 6C38.5 16 55 27 55 39.5${SKIRT}C9 27 25.5 16 32 6z`,
  // 고양이 — 몸은 젤리, 귀는 따로(EARS) 뒤에 그린다
  cat: BODY_PATH,
  // 찹쌀떡 — 납작하고 넓다
  mochi: `M32 19c14 0 23 9 23 20.5${SKIRT}C9 28 18 19 32 19z`,
};

/** 고양이 귀 — 몸 뒤에 그려서 머리에서 솟은 것처럼 보이게. */
function ears(fill: string): string {
  return `<path d="M15.5 25L14 7.5l13 8z" fill="${fill}"/><path d="M48.5 25L50 7.5l-13 8z" fill="${fill}"/><path d="M17.5 20.5l-.8-8.5 6.4 4.1z" fill="#FFFFFF" opacity="0.35"/><path d="M46.5 20.5l.8-8.5-6.4 4.1z" fill="#FFFFFF" opacity="0.35"/>`;
}

/** 젤리 표면의 빛 — 왼쪽 위 한 덩이. 이게 없으면 색만 칠한 도형으로 보인다. */
const SHINE = `<ellipse cx="23" cy="25" rx="6.5" ry="8.5" transform="rotate(-24 23 25)" fill="#FFFFFF" opacity="0.5"/><ellipse cx="41" cy="22.5" rx="2" ry="2.8" transform="rotate(-24 41 22.5)" fill="#FFFFFF" opacity="0.35"/>`;

/** 기분별 눈. 문자열로 돌려준다(이 파일 밖에서 조립하지 않는다 — 한 캐릭터 한 곳 규칙). */
function eyes(mood: CompanionMood): string {
  const ink = 'style="stroke:rgb(var(--ink))"';
  if (mood === "sleepy") {
    // 감은 눈 — 아래로 휜 호
    return `<g ${ink} stroke-width="2" stroke-linecap="round" fill="none"><path d="M22 37q4 3 8 0"/><path d="M36 37q4 3 8 0"/></g>`;
  }
  if (mood === "delighted" || mood === "afterglow") {
    // 웃는 눈 ^^
    return `<g ${ink} stroke-width="2" stroke-linecap="round" fill="none"><path d="M22 37q4-4 8 0"/><path d="M36 37q4-4 8 0"/></g>`;
  }
  // 평소 눈 — 까만 알 + 반짝이. 반짝이는 흰색 고정이다(배경이 뭐든 눈빛은 밝아야 한다).
  return `<g style="fill:rgb(var(--ink))"><ellipse cx="26" cy="37" rx="2.8" ry="3.4"/><ellipse cx="40" cy="37" rx="2.8" ry="3.4"/></g><circle cx="27.1" cy="35.5" r="1" fill="#FFFFFF"/><circle cx="41.1" cy="35.5" r="1" fill="#FFFFFF"/>`;
}

/** 씹는 입 — 동그란 입 하나. 위아래로 열렸다 닫히는 건 CSS(`.slime-chew`)가 한다. */
const CHEW_MOUTH = `<ellipse class="slime-chew" cx="33" cy="45" rx="3" ry="2.4" style="fill:rgb(var(--ink))"/>`;

function mouth(mood: CompanionMood): string {
  const d =
    mood === "delighted" || mood === "travelling"
      ? "M29 44q4 5 8 0" // 활짝
      : mood === "sleepy"
        ? "M31 44h4" // 일자
        : "M30 44q3 3 6 0"; // 살짝
  return `<path d="${d}" style="stroke:rgb(var(--ink))" stroke-width="1.8" stroke-linecap="round" fill="none"/>`;
}

/** 볼 — 젤리 속이 비쳐 보이는 정도로만. */
function cheeks(tone: string): string {
  return `<ellipse cx="20.5" cy="43" rx="3.4" ry="2.2" fill="${tone}" opacity="0.35"/><ellipse cx="45.5" cy="43" rx="3.4" ry="2.2" fill="${tone}" opacity="0.35"/>`;
}

/** 머리 위 별 — 꿈결 톤의 표식. 전 버전(구름)에서 그대로 가져왔다. */
const STAR = `<path d="M32 2.5l1.7 3.8 4 .5-2.9 2.8.8 4-3.6-2-3.6 2 .8-4L26.3 6.8l4-.5z" fill="#A86BE8"/>`;

/**
 * 우산 — 젖는 날씨. **머리 위**에 씌운다.
 *
 * 자리를 두 번 옮겼다. ① 처음엔 몸 **뒤** 오른쪽이었는데 슬라임이 바닥까지 넓어서
 *   귀처럼 보이는 덩어리만 남았다. ② 그래서 몸 **앞** 오른쪽으로 옮겼더니 이번엔
 *   옆에 세워 둔 물건처럼 보였다 — 오너가 말한 건 "우산 **쓰고**" 다(2026-11-05).
 *   ③ 그래서 지금은 머리 위다. 손잡이는 몸 **뒤**로 숨겨서(조립 순서가 몸보다 먼저)
 *   얼굴을 가로지르지 않는다 — 물리적으로도 손이 잡고 있는 자리라 자연스럽다.
 *
 * 아래 가장자리의 물결 셋은 우산살이다. 직선으로 두면 버섯이 된다.
 */
const UMBRELLA = `<g><path d="M32 16.5v24" stroke="#5E2E90" stroke-width="2" stroke-linecap="round"/><path d="M2 14Q32 -6 62 14Q51.5 9.5 42 14Q32 9 22 14Q12.5 9.5 2 14Z" fill="#7A3CBB"/><path d="M32 14Q32 4 22 14" fill="#9150D6" opacity="0.5"/><circle cx="32" cy="2.6" r="1.8" fill="#9150D6"/></g>`;

/**
 * 선글라스 — 맑은 날. **눈을 가린다**(아래 조립부에서 눈을 아예 안 그린다).
 *
 * 알을 두 개 그리고 가운데를 이은 다리 하나. 알이 눈보다 커야 선글라스로 읽힌다 —
 *   눈 크기에 맞추면 그냥 검은 눈이 된다.
 */
const SUNGLASSES = `<g><path d="M18.5 34.5h27" stroke="#2F2545" stroke-width="2.2" stroke-linecap="round"/><rect x="18" y="33" width="12.5" height="9.5" rx="4.2" fill="#2F2545"/><rect x="33.5" y="33" width="12.5" height="9.5" rx="4.2" fill="#2F2545"/><path d="M30.5 36.5h3" stroke="#2F2545" stroke-width="2" stroke-linecap="round"/><path d="M21 35.5q3 .5 4.5 2.5" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.55"/><path d="M36.5 35.5q3 .5 4.5 2.5" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.55"/></g>`;

/**
 * 목도리 — 눈 오는 날. 몸 아래쪽을 한 바퀴 두르고 한쪽 자락이 흘러내린다.
 *
 * 눈에 우산이 아니라 목도리인 이유는 `stage.ts` 의 `propFor` 에 적어 뒀다
 *   (눈은 피하는 것보다 추운 게 먼저다).
 * 슬라임은 목이 없어서 어디를 두를지가 문제다. 처음엔 y=43 쯤에 둘렀는데 **입 바로 밑**이라
 *   작게 보면 혀를 내민 것처럼 보였다(2026-11-05). 얼굴(눈 37 · 입 44)보다 확실히 아래인
 *   **y=47~51**, 즉 몸이 바닥에 퍼지기 직전이 목 자리다.
 */
const SCARF = `<g><path d="M13.5 51q18.5 5.5 37 0v-4.6q-18.5 5.5-37 0z" fill="#E0607A"/><path d="M43 50l3.8 9.6q.4 1-.7 1.4l-3.2 1.1q-1 .35-1.35-.65l-2.75-8.1z" fill="#C94A66"/><path d="M16.5 48.4q15.5 4.4 31 0" stroke="#FFFFFF" stroke-width="1.1" fill="none" opacity="0.3"/></g>`;

/** 졸 때만 뜨는 z. */
const SLEEP_Z = `<text x="50" y="16" style="fill:rgb(var(--muted))" font-size="10">z</text>`;

/**
 * 슬라임 한 마리. `viewBox="0 0 64 64"` 고정이라 크기는 쓰는 쪽이 CSS 로 정한다.
 *
 * ⚠️ 돌려주는 건 **신뢰된 문자열**이다 — 바깥 입력이 섞이지 않는다(전부 이 파일의 상수).
 *   그래서 `innerHTML` 에 꽂아도 안전하다. 나중에 여기에 사용자 글자(이름 등)를 넣게
 *   되면 그때는 반드시 이스케이프할 것.
 */
export function slimeSvgMarkup(options: SlimeOptions = {}): string {
  const {
    mood = "curious",
    prop = "none",
    star = true,
    decorative = true,
    className = "",
    chewing = false,
    style = DEFAULT_GURUMI,
    uid = "",
  } = options;
  // 상수 표에서만 고르므로 바깥 글자가 섞이지 않는다(위 ⚠️ 주석).
  const color = colorById(style.color);
  const body = BODY_BY_SHAPE[style.shape] ?? BODY_PATH;
  // 그라데이션 id 를 색마다 다르게 — 한 화면에 여러 색 구르미가 서면 같은 id 를 서로 덮어쓴다.
  const tag = uid.replace(/[^A-Za-z0-9_-]/g, "");
  const gel = `gurumi-gel-${color.id}${tag ? `-${tag}` : ""}`;

  return [
    `<svg viewBox="0 0 64 64"${className ? ` class="${className}"` : ""} role="img"${decorative ? ' aria-hidden="true"' : ""}>`,
    `<defs><linearGradient id="${gel}" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="${color.stops[0]}"/><stop offset="62%" stop-color="${color.stops[1]}"/><stop offset="100%" stop-color="${color.stops[2]}"/>`,
    `</linearGradient></defs>`,
    // 바닥 그림자 — 슬라임이 바닥에 **닿아 있다**는 걸 말해 준다. 돔만 있으면 또 떠 보인다.
    `<ellipse cx="32" cy="55.5" rx="20" ry="2.6" style="fill:rgb(var(--ink))" opacity="0.14"/>`,
    // 우산은 몸보다 **뒤**다 — 손잡이를 몸이 가려 줘야 얼굴을 안 가로지른다(위 주석 ③).
    prop === "umbrella" ? UMBRELLA : "",
    style.shape === "cat" ? ears(color.stops[1]) : "",
    `<path d="${body}" fill="url(#${gel})"/>`,
    SHINE,
    // 우산을 썼으면 별은 안 보인다 — 우산 아래 있는 것이니 그리면 우산을 뚫는다.
    star && prop !== "umbrella" && style.shape !== "cat" ? STAR : "",
    cheeks(color.stops[2]),
    // 선글라스를 썼으면 눈은 **그리지 않는다.** 밑에 깔아 두면 짙은 알 뒤로
    //   눈동자가 비쳐서 번져 보인다 — 안 보일 걸 그리면 흐려질 뿐이다.
    prop === "sunglasses" ? SUNGLASSES : eyes(chewing ? "delighted" : mood),
    chewing ? CHEW_MOUTH : mouth(mood),
    // 목도리는 몸·얼굴보다 앞이다 — 두르는 물건이라 뒤에 두면 몸에 먹힌다.
    prop === "scarf" ? SCARF : "",
    mood === "sleepy" ? SLEEP_Z : "",
    `</svg>`,
  ].join("");
}
