// [위치입력] 반경 슬라이더 값 ↔ 미터 변환. (Step 2)

/** 반경 허용 범위(m): 1km ~ 5km. */
export const MIN_RADIUS_M = 1000;
export const MAX_RADIUS_M = 5000;
export const DEFAULT_RADIUS_M = 2000;

/** 슬라이더 km 값을 안전한 미터 값으로 클램프해 변환. */
export function kmToRadiusM(km: number): number {
  const m = Math.round(km * 1000);
  return Math.min(MAX_RADIUS_M, Math.max(MIN_RADIUS_M, m));
}
