// [여행루트] Day 단위 동선 거리/구간. (V2)
// 순수함수 — 단위 테스트 대상.
//
// 여기 값은 Haversine 직선거리 기반 **근사치**다. 화면에 즉시 보여주기 위한 용도이고,
// 실제 도보/차 이동시간은 V6에서 Routes API를 Day당 1회만 불러 덮어쓴다(비용 통제, 기획서 §8-2).
import type { LatLng, Stop } from "@/types";
import { estimateWalkMinutes, haversineM, pathDistanceM } from "@/modules/geo/distance";
import { sortStops } from "./reorder";

/** 두 지점 사이 한 구간. from이 null이면 기준 위치(숙소)에서 첫 방문지로 가는 구간. */
export interface RouteLeg {
  fromStopId: string | null;
  toStopId: string;
  distanceM: number;
  walkMinutes: number;
}

/**
 * Day의 총 이동거리(m). 방문지가 없으면 null.
 * base를 주면 "숙소 → 첫 방문지" 구간까지 포함한다.
 */
export function dayDistanceM(stops: Stop[], base?: LatLng | null): number | null {
  const sorted = sortStops(stops);
  if (sorted.length === 0) return null;
  const points: LatLng[] = sorted.map((s) => s.place.location);
  if (base) points.unshift(base);
  return Math.round(pathDistanceM(points));
}

/** Day의 구간 목록(카드 사이에 "도보 12분"을 끼워 넣기 위한 값). */
export function routeLegs(stops: Stop[], base?: LatLng | null): RouteLeg[] {
  const sorted = sortStops(stops);
  const legs: RouteLeg[] = [];

  let prevPoint: LatLng | null = base ?? null;
  let prevId: string | null = null;

  for (const stop of sorted) {
    if (prevPoint) {
      const distanceM = Math.round(haversineM(prevPoint, stop.place.location));
      legs.push({
        fromStopId: prevId,
        toStopId: stop.id,
        distanceM,
        walkMinutes: estimateWalkMinutes(distanceM),
      });
    }
    prevPoint = stop.place.location;
    prevId = stop.id;
  }

  return legs;
}
