import { describe, expect, it } from "vitest";
import {
  DEFAULT_GURUMI,
  GURUMI_COLORS,
  GURUMI_SHAPES,
  defaultGurumiFor,
  formatGurumiStyle,
  gurumiOf,
  parseGurumiStyle,
} from "@/modules/companion/gurumiStyle";
import { slimeSvgMarkup } from "@/modules/companion/slime";

describe("gurumi style", () => {
  it("parses only known shape:color pairs", () => {
    expect(parseGurumiStyle("cat:mint")).toEqual({ shape: "cat", color: "mint" });
    expect(parseGurumiStyle("cat:neon")).toBeNull();
    expect(parseGurumiStyle("dog:mint")).toBeNull();
    expect(parseGurumiStyle("cat:mint:x")).toBeNull();
    expect(parseGurumiStyle(null)).toBeNull();
    expect(formatGurumiStyle({ shape: "drop", color: "sky" })).toBe("drop:sky");
  });

  it("gives the first 8 members all different colors, starting from the original Gurumi", () => {
    expect(defaultGurumiFor(0)).toEqual(DEFAULT_GURUMI);
    const firstEight = Array.from({ length: 8 }, (_, i) => defaultGurumiFor(i).color);
    expect(new Set(firstEight).size).toBe(8);
    const looks = Array.from({ length: 8 }, (_, i) => formatGurumiStyle(defaultGurumiFor(i)));
    expect(new Set(looks).size).toBe(8);
  });

  it("uses the saved choice when there is one", () => {
    expect(gurumiOf("mochi:lemon", 3)).toEqual({ shape: "mochi", color: "lemon" });
    expect(gurumiOf("broken", 1)).toEqual(defaultGurumiFor(1));
  });
});

describe("slimeSvgMarkup with a style", () => {
  it("draws every shape and color with its own gradient id", () => {
    for (const shape of GURUMI_SHAPES) {
      for (const color of GURUMI_COLORS) {
        const svg = slimeSvgMarkup({ style: { shape: shape.id, color: color.id } });
        expect(svg).toContain(`id="gurumi-gel-${color.id}"`);
        expect(svg).toContain(`url(#gurumi-gel-${color.id})`);
        expect(svg).toContain(color.stops[0]);
      }
    }
  });

  it("gives the cat ears instead of the star", () => {
    const cat = slimeSvgMarkup({ style: { shape: "cat", color: "mint" } });
    expect(cat).toContain("M15.5 25L14 7.5");
    expect(cat).not.toContain("M32 2.5l1.7");
    expect(slimeSvgMarkup({})).toContain("M32 2.5l1.7"); // 원래 구르미는 별 그대로
  });
});
