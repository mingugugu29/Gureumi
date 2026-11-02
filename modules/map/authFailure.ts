// [지도표시] Google 인증 실패 신호. (S3)
//
// 왜 따로 필요한가: 키가 거부돼도 **스크립트 로드 자체는 성공한다.**
//   loadGoogleMaps()는 resolve 되고 화면은 "ready"가 되는데 지도만 빈 칸으로 남는다.
//   원인은 콘솔의 ExpiredKeyMapError 뿐이라, 콘솔을 안 보면 영영 알 수 없다.
//
//   Google은 이럴 때 전역 콜백 `window.gm_authFailure()` 를 호출한다.
//   그걸 받아 화면에 "키가 거부됐다"고 띄우는 게 이 모듈의 역할이다.

/** 화면에 그대로 보여줄 안내문. 원인 후보를 짚어준다. */
export const MAP_AUTH_FAILURE_MESSAGE =
  "Google이 지도 키를 거부했습니다. 키가 삭제·재발급됐거나, 리퍼러 제한에 현재 주소가 빠졌거나, 결제 계정이 꺼져 있을 수 있습니다. /settings 에서 키를 확인하세요.";

let failed = false;
const listeners = new Set<() => void>();

/** Google이 인증 실패를 알려왔을 때 호출된다. */
export function markMapAuthFailed(): void {
  if (failed) return;
  failed = true;
  for (const cb of listeners) cb();
}

export function isMapAuthFailed(): boolean {
  return failed;
}

/**
 * 인증 실패를 구독한다. **이미 실패한 뒤에 구독해도 즉시 한 번 불린다**
 * — 지도 컴포넌트가 나중에 마운트돼도 안내를 놓치지 않도록.
 * @returns 구독 해제 함수
 */
export function onMapAuthFailure(cb: () => void): () => void {
  if (failed) {
    cb();
    return () => {};
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** 테스트 전용 — 모듈 상태를 초기화한다. */
export function resetMapAuthFailure(): void {
  failed = false;
  listeners.clear();
}
