// [지도표시] Google 인증 실패 신호 테스트. (S3)
//
// 이 신호를 놓치면 사용자는 "빈 지도"만 보고 원인을 못 찾는다(실제로 한 번 겪음).
// 특히 **나중에 마운트된 컴포넌트도 알림을 받아야** 한다는 게 핵심.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAP_AUTH_FAILURE_MESSAGE,
  isMapAuthFailed,
  markMapAuthFailed,
  onMapAuthFailure,
  resetMapAuthFailure,
} from "@/modules/map/authFailure";

afterEach(() => {
  resetMapAuthFailure();
});

describe("markMapAuthFailed", () => {
  it("실패 전에는 false", () => {
    expect(isMapAuthFailed()).toBe(false);
  });

  it("실패를 기록한다", () => {
    markMapAuthFailed();
    expect(isMapAuthFailed()).toBe(true);
  });

  it("구독자에게 알린다", () => {
    const cb = vi.fn();
    onMapAuthFailure(cb);
    markMapAuthFailed();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("여러 구독자 모두에게 알린다", () => {
    const a = vi.fn();
    const b = vi.fn();
    onMapAuthFailure(a);
    onMapAuthFailure(b);
    markMapAuthFailed();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("두 번 실패해도 한 번만 알린다(안내문 중복 방지)", () => {
    const cb = vi.fn();
    onMapAuthFailure(cb);
    markMapAuthFailed();
    markMapAuthFailed();
    expect(cb).toHaveBeenCalledTimes(1);
  });
});

describe("늦게 구독해도 놓치지 않는다", () => {
  it("이미 실패한 뒤 구독하면 즉시 불린다", () => {
    markMapAuthFailed();
    const cb = vi.fn();
    onMapAuthFailure(cb);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("그 경우 해제 함수를 불러도 터지지 않는다", () => {
    markMapAuthFailed();
    const unsubscribe = onMapAuthFailure(vi.fn());
    expect(() => unsubscribe()).not.toThrow();
  });
});

describe("구독 해제", () => {
  it("해제하면 더 이상 알림을 받지 않는다", () => {
    const cb = vi.fn();
    const unsubscribe = onMapAuthFailure(cb);
    unsubscribe();
    markMapAuthFailed();
    expect(cb).not.toHaveBeenCalled();
  });
});

describe("안내문", () => {
  it("원인 후보와 다음 행동을 담는다", () => {
    expect(MAP_AUTH_FAILURE_MESSAGE).toContain("리퍼러");
    expect(MAP_AUTH_FAILURE_MESSAGE).toContain("/settings");
  });
});
