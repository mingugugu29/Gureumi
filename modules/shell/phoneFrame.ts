// [데모] 폰 틀(PhoneFrame)로 감쌀지 정하는 규칙 — PhoneFrame 과 RouteEditor 가 같이 쓴다.
//
// 왜 따로 뺐나 (2026-11-19 브라우저 QA)
//   넓은 창에서 PhoneFrame 은 처음 그린 화면(편집기)을 걷어내고 iframe 에 같은 주소를 띄운다.
//   걷어내기 전 한 번 그려진 편집기도 effect 가 돈다 → 초안이 "이 폰의 여행"으로 **두 번** 저장됐다
//   (바깥 창 1번 + iframe 1번, 0.46초 차이). 편집기가 "곧 걷어질 화면"인지 같은 규칙으로 알아야 한다.

/** 이 너비보다 넓으면 폰 틀로 감싼다. */
export const FRAME_FROM_PX = 640;

/** PhoneFrame 의 iframe 표시 — 틀 안 화면이 "구르미 폰 틀 안"인지 이것으로 안다. */
export const PHONE_FRAME_ATTR = "data-gurumi-phone-frame";

export interface FrameInput {
  /** 이미 다른 창(iframe) 안인가 — 다른 사이트라 알 수 없으면 true 로 넘긴다. */
  inFrame: boolean;
  /** 주소의 `?frame=` 값(없으면 null). "0" 이면 넓은 화면 그대로. */
  frameParam: string | null;
  /** 창 너비(px). */
  width: number;
}

/** 순수 규칙 — 폰 틀로 감싸야 하면 true. */
export function shouldFrame({ inFrame, frameParam, width }: FrameInput): boolean {
  if (inFrame) return false;
  if (frameParam === "0") return false;
  return width >= FRAME_FROM_PX;
}

/** 지금 이 창이 폰 틀로 감싸질 창인가(브라우저에서만). 서버에선 false. */
export function framesThisWindow(): boolean {
  if (typeof window === "undefined") return false;
  let inFrame = false;
  try {
    inFrame = window.self !== window.top;
  } catch {
    inFrame = true; // 다른 사이트 틀 안 — 건드리지 않는다
  }
  return shouldFrame({
    inFrame,
    frameParam: new URL(window.location.href).searchParams.get("frame"),
    width: window.innerWidth,
  });
}

/**
 * 폰 틀(같은 사이트 iframe) 안이면 **바깥 창**을 `path` 로 옮기고 true. 틀 밖이면 아무것도 안 하고 false.
 *   틀 안에서만 옮기면 바깥 주소는 초안(/trip/demo?…) 그대로라, 새로고침하면 여행이 또 생긴다.
 */
export function replaceTopIfFramed(path: string): boolean {
  if (typeof window === "undefined" || window.self === window.top || !window.top) return false;
  try {
    // **구르미 폰 틀**(PhoneFrame 의 iframe)일 때만 — 같은 사이트의 다른 iframe 이 바깥 창을 옮기면 안 된다(Codex 19720ae).
    //   다른 사이트 틀이면 frameElement 가 null 이거나 접근에서 막힌다 — 그땐 틀 안만 옮긴다.
    if (window.frameElement?.getAttribute(PHONE_FRAME_ATTR) == null) return false;
    window.top.location.replace(path);
    return true;
  } catch {
    return false;
  }
}
