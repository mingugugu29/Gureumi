// [셸] 화면 전환 방향 기억. (V5-모바일 흐름)
//
// 왜 필요한가: 폰에서 "다음"으로 들어온 화면과 "뒤로"로 돌아온 화면이 같은 방향으로
//   미끄러지면 지금 앞으로 가는 중인지 되돌아온 건지 알 수 없다. 방향은 **떠나는 쪽**이
//   알고 **도착한 쪽**이 읽어야 한다 — 그 사이를 저장소 한 칸으로 잇는다.
//
// 왜 sessionStorage 인가: 새 탭에서는 비어 있어야 한다(방향이 남아 있으면 첫 화면이
//   엉뚱하게 미끄러진다). 모듈 메모리로는 안 된다 — Next.js 클라이언트 이동은 메모리를
//   유지하지만 새로고침은 날린다. 양쪽에서 같게 동작해야 한다.

export type NavDirection = "forward" | "back";

/** sessionStorage 키. 앱 전체에서 이 한 칸만 쓴다. */
export const NAV_DIRECTION_KEY = "trip_nav_direction";

/**
 * 저장소에서 쓰는 것만 추린 최소 모양.
 * 테스트에서 가짜를 넣을 수 있게 분리해 뒀다(실제 sessionStorage 는 node 에 없다).
 */
export interface DirectionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function isDirection(value: unknown): value is NavDirection {
  return value === "forward" || value === "back";
}

/**
 * 브라우저 sessionStorage. 서버 렌더링에는 없고,
 * 사파리 사생활 보호 모드에서는 **접근 자체가 throw** 한다 — 그래서 try 로 감싼다.
 */
export function browserStore(): DirectionStore | null {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** 떠나기 직전에 호출한다. 다음 화면이 이 방향으로 들어온다. */
export function markDirection(
  direction: NavDirection,
  store: DirectionStore | null = browserStore(),
): void {
  try {
    store?.setItem(NAV_DIRECTION_KEY, direction);
  } catch {
    // 저장이 안 되면 방향 없는 기본 전환으로 떨어진다 — 화면이 멈추는 것보다 낫다.
  }
}

/**
 * 도착한 화면이 **한 번만** 읽는다. 읽으면 지운다 —
 * 남겨두면 새로고침할 때마다 같은 방향으로 또 미끄러진다.
 */
export function consumeDirection(
  store: DirectionStore | null = browserStore(),
): NavDirection | null {
  try {
    const raw = store?.getItem(NAV_DIRECTION_KEY) ?? null;
    store?.removeItem(NAV_DIRECTION_KEY);
    return isDirection(raw) ? raw : null;
  } catch {
    return null;
  }
}

/**
 * 방향에 맞는 등장 애니메이션 클래스(globals.css 에 정의).
 * 방향을 모르면 제자리에서 올라오는 기본 전환 — 주소를 직접 치고 들어온 경우다.
 */
export function enterClass(direction: NavDirection | null): string {
  if (direction === "forward") return "page-shell-forward";
  if (direction === "back") return "page-shell-back";
  return "page-shell";
}
