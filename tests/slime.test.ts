import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BODY_PATH, slimeSvgMarkup } from "@/modules/companion/slime";
import type { CompanionMood } from "@/modules/companion/mood";

const MOODS: CompanionMood[] = [
  "sleepy",
  "curious",
  "excited",
  "packing",
  "travelling",
  "afterglow",
  "rainy",
  "delighted",
];

describe("구르미(슬라임) 그림", () => {
  it("svg 하나를 돌려준다", () => {
    const svg = slimeSvgMarkup();
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg.match(/<svg/g)).toHaveLength(1);
  });

  it("기분이 뭐든 눈과 입은 반드시 있다 — 표정 없는 덩어리가 나오면 안 된다", () => {
    for (const mood of MOODS) {
      const svg = slimeSvgMarkup({ mood });
      // 눈은 기분에 따라 호(path) 또는 알(ellipse) 이다. 둘 중 하나는 있어야 한다.
      expect(svg).toMatch(/<ellipse|<path/);
      expect(svg).toContain("stroke-linecap=\"round\""); // 입
    }
  });

  it("소품은 날씨에 맞는 것만 나온다", () => {
    const umbrella = slimeSvgMarkup({ prop: "umbrella" });
    expect(umbrella).toContain("#7A3CBB"); // 우산
    expect(slimeSvgMarkup({ prop: "none" })).not.toContain("#7A3CBB");
  });

  it("우산은 **머리 위**다 — 몸보다 먼저 그려야 손잡이가 얼굴을 안 가로지른다(2026-11-05)", () => {
    const svg = slimeSvgMarkup({ prop: "umbrella" });
    expect(svg.indexOf("#7A3CBB")).toBeLessThan(svg.indexOf("url(#gurumi-gel-grape)"));
  });

  it("우산을 쓰면 별은 안 보인다 — 우산 아래 있는데 그리면 우산을 뚫는다", () => {
    expect(slimeSvgMarkup({ star: true, prop: "umbrella" })).not.toContain("M32 2.5");
    expect(slimeSvgMarkup({ star: true, prop: "none" })).toContain("M32 2.5");
  });

  it("선글라스를 쓰면 눈을 안 그린다 — 짙은 알 뒤로 비쳐서 번져 보인다", () => {
    const shades = slimeSvgMarkup({ prop: "sunglasses", mood: "curious" });
    expect(shades).toContain("#2F2545"); // 알
    expect(shades).not.toContain('cx="26" cy="37"'); // 평소 눈
  });

  it("목도리는 몸보다 앞이다 — 두르는 물건이라 뒤에 두면 몸에 먹힌다", () => {
    const svg = slimeSvgMarkup({ prop: "scarf" });
    expect(svg.indexOf("#E0607A")).toBeGreaterThan(svg.indexOf("url(#gurumi-gel-grape)"));
  });

  it("별은 끌 수 있다 — 작은 지도 마커에서는 별이 몸만큼 커 보인다", () => {
    expect(slimeSvgMarkup({ star: true })).toContain("M32 2.5");
    const noStar = slimeSvgMarkup({ star: false });
    expect(noStar).not.toContain("M32 2.5");
  });

  it("졸 때만 z 가 뜬다", () => {
    expect(slimeSvgMarkup({ mood: "sleepy" })).toContain(">z<");
    expect(slimeSvgMarkup({ mood: "curious" })).not.toContain(">z<");
  });

  it("장식이 기본이다(aria-hidden) — 화면 낭독기가 '그림'이라고 읽을 이유가 없다", () => {
    expect(slimeSvgMarkup()).toContain('aria-hidden="true"');
    expect(slimeSvgMarkup({ decorative: false })).not.toContain("aria-hidden");
  });

  /**
   * 회귀 방지 — 이 그림은 React 밖에서 `innerHTML` 로도 꽂힌다(지도 마커).
   * Tailwind 는 소스에 글자로 보이는 클래스만 빌드에 넣으므로, 여기에 `text-*` 같은
   * 색 클래스를 쓰면 **지도에서만 색이 없는 캐릭터**가 선다. 그래서 색은 CSS 변수나
   * 리터럴이어야 한다. (slime.ts 머리말과 같은 이야기 — 글로 적는 대신 여기서 막는다.)
   */
  it("색을 Tailwind 클래스로 쓰지 않는다", () => {
    for (const mood of MOODS) {
      const svg = slimeSvgMarkup({ mood, prop: "umbrella" });
      expect(svg).not.toMatch(/class="[^"]*text-/);
      expect(svg).not.toMatch(/class="[^"]*fill-/);
    }
  });

  it("색은 CSS 변수로 쓴다 — 다크 모드가 따라와야 한다", () => {
    expect(slimeSvgMarkup()).toContain("rgb(var(--ink))");
  });
});

describe("파비콘 — 탭 속 구르미", () => {
  const favicon = readFileSync("app/icon.svg", "utf8");

  /**
   * 파비콘은 Next 가 빌드 때 **파일 그대로** 집어가는 정적 자산이라 `slimeSvgMarkup` 을
   * 부르지 못한다. 그래서 그림이 한 벌 더 있는데, 둘이 갈라지면 탭 아이콘과 앱 속
   * 캐릭터가 **다른 생물**이 된다. 사람이 알아채기 어려운 종류라 여기서 센다.
   */
  it("몸통이 slime.ts 와 같은 path 다", () => {
    expect(favicon).toContain(BODY_PATH);
  });

  it("별은 없다 — 16px 로 줄면 별이 몸만큼 커 보인다", () => {
    expect(favicon).not.toContain("M32 2.5");
  });

  it("배경이 깔려 있다 — 없으면 밝은 탭에서 연보라가 사라진다", () => {
    expect(favicon).toMatch(/<rect[^>]*fill="#4A3C63"/);
  });
});
