// 폰 틀 규칙 — PhoneFrame 과 RouteEditor 가 같은 규칙을 봐야 초안이 한 번만 저장된다(2026-11-19 QA).
import { describe, expect, it } from "vitest";
import { FRAME_FROM_PX, shouldFrame } from "@/modules/shell/phoneFrame";

describe("shouldFrame", () => {
  it("넓은 창이면 폰 틀로 감싼다", () => {
    expect(shouldFrame({ inFrame: false, frameParam: null, width: 1440 })).toBe(true);
    expect(shouldFrame({ inFrame: false, frameParam: null, width: FRAME_FROM_PX })).toBe(true);
  });

  it("폰(좁은 창)이면 그대로", () => {
    expect(shouldFrame({ inFrame: false, frameParam: null, width: 390 })).toBe(false);
    expect(shouldFrame({ inFrame: false, frameParam: null, width: FRAME_FROM_PX - 1 })).toBe(false);
  });

  it("이미 틀 안이면 또 감싸지 않는다 — 틀 안 화면이 저장을 맡는다", () => {
    expect(shouldFrame({ inFrame: true, frameParam: null, width: 1440 })).toBe(false);
  });

  it("?frame=0 이면 넓은 화면 그대로", () => {
    expect(shouldFrame({ inFrame: false, frameParam: "0", width: 1440 })).toBe(false);
    expect(shouldFrame({ inFrame: false, frameParam: "1", width: 1440 })).toBe(true);
  });
});
