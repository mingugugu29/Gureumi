// [지도] 내 위치 — 판정·문구. (V6-d)
// 순수함수 — 단위 테스트 대상. 브라우저 API 를 **부르지 않는다**(값만 해석한다).
//
// 왜 떼어내나: 위치는 실패하는 경로가 성공보다 많다(거부·시간초과·HTTPS 아님·장치 없음).
//   각각 사용자에게 할 말이 다른데, 그 분기를 컴포넌트에 두면 어느 경우가 빠졌는지
//   화면을 띄워 보기 전에는 알 수 없다. 여기 모아 두면 테스트로 전부 셀 수 있다.

/** 내 위치의 상태. 화면은 이 값만 보고 그린다. */
export type GeoStatus =
  /** 아직 물어보지 않았다(버튼만 있는 상태). */
  | "idle"
  /** 물어보는 중 — 브라우저 권한 창이 떠 있을 수 있다. */
  | "asking"
  /** 받아서 따라가는 중. */
  | "watching"
  /** 사용자가 거부했다. 다시 물어도 브라우저가 조용히 거부한다. */
  | "denied"
  /** 거부는 아닌데 못 받았다(신호 없음·시간초과 등). */
  | "error"
  /** 이 브라우저/환경에서는 쓸 수 없다(HTTPS 아님 등). */
  | "unsupported";

/**
 * GeolocationPositionError.code → 상태.
 * 숫자 상수를 쓰는 이유: 테스트 환경에는 `GeolocationPositionError` 전역이 없다.
 */
export function statusFromErrorCode(code: number): GeoStatus {
  if (code === 1) return "denied"; // PERMISSION_DENIED
  return "error"; // POSITION_UNAVAILABLE(2) · TIMEOUT(3)
}

/**
 * 사람에게 보여줄 한 줄. 정상(idle·asking·watching)이면 null —
 *   잘 되고 있을 때 화면에 글자를 늘리지 않는다.
 *
 * 거부 문구에 **"주소창 자물쇠"** 를 적는 이유: 한 번 거부하면 버튼을 아무리 눌러도
 *   브라우저가 창을 다시 띄우지 않는다. 그 사실을 안 알려 주면 사용자는 고장으로 본다.
 */
export function geoStatusText(status: GeoStatus): string | null {
  switch (status) {
    case "idle":
    case "asking":
    case "watching":
      return null;
    case "denied":
      return "위치 권한이 꺼져 있어요 — 주소창 자물쇠에서 허용으로 바꾸면 보여요";
    case "error":
      return "지금 위치를 찾지 못했어요. 잠시 뒤 다시 눌러 보세요";
    case "unsupported":
      return "이 브라우저에서는 내 위치를 쓸 수 없어요";
  }
}

/** 다시 눌러 볼 수 있는 상태인가 — 거부는 눌러도 소용없다(브라우저가 막는다). */
export function canRetry(status: GeoStatus): boolean {
  return status === "idle" || status === "error";
}

/**
 * 위치가 **여행지에서 너무 먼가**. 멀면 지도를 거기로 끌고 가지 않는다.
 *
 * 왜 필요한가: 여행 전에는 보통 집에서 일정을 짠다. 그때 "내 위치로 이동"이 자동으로
 *   돌면 전주 일정을 보다가 서울로 튕긴다. 그래서 **멀면 마커만 두고 화면은 안 움직인다.**
 *   (버튼을 직접 누르면 그때는 간다 — 명시적으로 요청한 거니까.)
 *
 * @param thresholdKm 이 거리를 넘으면 "멀다". 기본 80km ≈ 인접 도시 바깥.
 */
export function isFarFromTrip(
  distanceM: number | null,
  thresholdKm = 80,
): boolean {
  if (distanceM == null || !Number.isFinite(distanceM)) return false;
  return distanceM > thresholdKm * 1000;
}
