import { describe, expect, it } from "vitest";
import {
  NAV_DIRECTION_KEY,
  consumeDirection,
  enterClass,
  markDirection,
  type DirectionStore,
} from "@/modules/shell/navDirection";

/** sessionStorage 대역. node 환경에는 진짜가 없다. */
function fakeStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const store: DirectionStore & { data: Map<string, string> } = {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
  return store;
}

/** 접근만 해도 터지는 저장소(사파리 사생활 보호 모드). */
const hostileStore: DirectionStore = {
  getItem() {
    throw new Error("SecurityError");
  },
  setItem() {
    throw new Error("SecurityError");
  },
  removeItem() {
    throw new Error("SecurityError");
  },
};

describe("markDirection", () => {
  it("방향을 저장소에 남긴다", () => {
    const store = fakeStore();
    markDirection("forward", store);
    expect(store.data.get(NAV_DIRECTION_KEY)).toBe("forward");
  });

  it("나중에 남긴 방향이 앞의 것을 덮는다", () => {
    const store = fakeStore();
    markDirection("forward", store);
    markDirection("back", store);
    expect(store.data.get(NAV_DIRECTION_KEY)).toBe("back");
  });

  it("저장소가 없거나 터져도 던지지 않는다", () => {
    expect(() => markDirection("forward", null)).not.toThrow();
    expect(() => markDirection("forward", hostileStore)).not.toThrow();
  });
});

describe("consumeDirection", () => {
  it("남겨둔 방향을 읽는다", () => {
    const store = fakeStore({ [NAV_DIRECTION_KEY]: "back" });
    expect(consumeDirection(store)).toBe("back");
  });

  it("읽으면 지운다 — 새로고침마다 또 미끄러지면 안 된다", () => {
    const store = fakeStore({ [NAV_DIRECTION_KEY]: "forward" });
    expect(consumeDirection(store)).toBe("forward");
    expect(store.data.has(NAV_DIRECTION_KEY)).toBe(false);
    expect(consumeDirection(store)).toBeNull();
  });

  it("비어 있으면 null", () => {
    expect(consumeDirection(fakeStore())).toBeNull();
  });

  it("엉뚱한 값이 들어 있으면 null — 그리고 치운다", () => {
    const store = fakeStore({ [NAV_DIRECTION_KEY]: "sideways" });
    expect(consumeDirection(store)).toBeNull();
    expect(store.data.has(NAV_DIRECTION_KEY)).toBe(false);
  });

  it("저장소가 없거나 터지면 null로 떨어진다", () => {
    expect(consumeDirection(null)).toBeNull();
    expect(consumeDirection(hostileStore)).toBeNull();
  });
});

describe("enterClass", () => {
  it("방향마다 다른 애니메이션을 고른다", () => {
    expect(enterClass("forward")).toBe("page-shell-forward");
    expect(enterClass("back")).toBe("page-shell-back");
  });

  it("방향을 모르면 기본 전환 — 주소를 직접 치고 들어온 경우다", () => {
    expect(enterClass(null)).toBe("page-shell");
  });

  it("세 클래스가 서로 겹치지 않는다", () => {
    const all = [enterClass("forward"), enterClass("back"), enterClass(null)];
    expect(new Set(all).size).toBe(3);
  });
});

describe("markDirection → consumeDirection 왕복", () => {
  it("떠난 쪽이 남기고 도착한 쪽이 한 번 읽는다", () => {
    const store = fakeStore();
    markDirection("forward", store);
    expect(enterClass(consumeDirection(store))).toBe("page-shell-forward");
    // 같은 화면을 새로고침하면 방향이 없다 → 기본 전환
    expect(enterClass(consumeDirection(store))).toBe("page-shell");
  });
});
