// [공용] 좌표 거리 계산. v1(코스)·v2(여행 루트) 양쪽에서 쓴다.
// 원래 modules/course/route.ts 에 있던 것을 공용 위치로 옮겼다 —
//   v1 코스 경로가 제거돼도 거리 계산은 남아야 하므로.
//   modules/course/route.ts 는 하위호환을 위해 여기서 re-export 한다.
import type { LatLng } from "@/types";

const EARTH_RADIUS_M = 6_371_000;

/** 두 좌표 간 직선거리(m). 순수함수 — 단위 테스트 대상. */
export function haversineM(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** 직선거리 → 예상 도보시간(분). 보정계수 1.3, 보행속도 약 80m/분. */
export function estimateWalkMinutes(straightDistM: number): number {
  const walkingDistM = straightDistM * 1.3;
  return Math.round(walkingDistM / 80);
}

/**
 * 여러 지점을 순서대로 이은 총 직선거리(m).
 * 지점이 0~1개면 0. Routes API 호출 전 화면에 즉시 보여줄 근사치로 쓴다.
 */
export function pathDistanceM(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineM(points[i - 1], points[i]);
  }
  return total;
}
