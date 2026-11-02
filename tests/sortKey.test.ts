import { describe, expect, it } from "vitest";
import {
  MIN_SORT_KEY_GAP,
  SORT_KEY_STEP,
  canInsertBetween,
  needsReindex,
  reindex,
  sortKeyBetween,
  sortKeyForAppend,
} from "@/modules/trip/sortKey";

describe("sortKeyBetween", () => {
  it("빈 목록이면 STEP을 돌려준다", () => {
    expect(sortKeyBetween(null, null)).toBe(SORT_KEY_STEP);
  });

  it("맨 앞에 넣으면 첫 키의 절반", () => {
    expect(sortKeyBetween(null, 1024)).toBe(512);
  });

  it("맨 뒤에 넣으면 마지막 키 + STEP", () => {
    expect(sortKeyBetween(1024, null)).toBe(1024 + SORT_KEY_STEP);
  });

  it("두 키 사이면 중간값", () => {
    expect(sortKeyBetween(1024, 2048)).toBe(1536);
  });

  it("중간 삽입을 반복해도 항상 두 키 사이에 들어간다", () => {
    let before = 1024;
    const after = 2048;
    for (let i = 0; i < 20; i += 1) {
      const key = sortKeyBetween(before, after);
      expect(key).toBeGreaterThan(before);
      expect(key).toBeLessThan(after);
      before = key; // 같은 자리에 계속 끼워 넣는 최악 시나리오
    }
  });

  it("간격이 바닥나면 던진다", () => {
    expect(() => sortKeyBetween(1, 1 + MIN_SORT_KEY_GAP / 2)).toThrow();
  });

  it("정렬키가 같으면 끼워 넣을 수 없다", () => {
    expect(canInsertBetween(1024, 1024)).toBe(false);
    expect(needsReindex(1024, 1024)).toBe(true);
  });
});

describe("sortKeyForAppend", () => {
  it("첫 항목이면 STEP", () => {
    expect(sortKeyForAppend(null)).toBe(SORT_KEY_STEP);
  });

  it("뒤에 붙일수록 STEP씩 증가", () => {
    expect(sortKeyForAppend(SORT_KEY_STEP)).toBe(SORT_KEY_STEP * 2);
  });
});

describe("reindex", () => {
  it("균등 간격으로 다시 매긴다", () => {
    expect(reindex(3)).toEqual([SORT_KEY_STEP, SORT_KEY_STEP * 2, SORT_KEY_STEP * 3]);
  });

  it("0개면 빈 배열", () => {
    expect(reindex(0)).toEqual([]);
  });
});
