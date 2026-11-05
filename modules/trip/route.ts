// [여행루트] Day 단위 동선 거리/구간. (V2 → V6-a 이동수단·실측 덮어쓰기)
// 순수함수 — 단위 테스트 대상.
//
// 구간 값은 두 겹이다.
//   ① 기본은 Haversine 직선거리 기반 **추정치**(`source: "estimate"`). 키가 없어도,
//      응답을 기다리지 않아도 화면에 즉시 뜬다.
//   ② Routes API 가 Day당 1콜로 재어 온 값이 도착하면 그 위에 덮는다
//      (`source: "routes"`, `applyMeasuredLegs`). 비용 통제는 기획서 §8-2 4번.
// 화면은 둘을 구분해 보여준다 — "추정" 과 "실제 경로" 를 같은 말투로 적으면 거짓말이 된다.
import type { LatLng, Stop } from "@/types";
import { haversineM, pathDistanceM } from "@/modules/geo/distance";
import {
  DEFAULT_TRAVEL_MODE,
  estimateMinutes,
  type MeasuredLeg,
  type TravelMode,
} from "./travel";
import { sortStops } from "./reorder";

/** 값의 출처. 화면에서 "추정"을 숨기지 않기 위해 구간마다 들고 다닌다. */
export type LegSource = "estimate" | "routes";

/** 두 지점 사이 한 구간. from이 null이면 기준 위치(숙소)에서 첫 방문지로 가는 구간. */
export interface RouteLeg {
  fromStopId: string | null;
  toStopId: string;
  distanceM: number;
  /** 이동시간(분). mode·source에 따라 의미가 다르다. */
  minutes: number;
  mode: TravelMode;
  source: LegSource;
}

/**
 * Day의 총 이동거리(m). 방문지가 없으면 null.
 * base를 주면 "숙소 → 첫 방문지" 구간까지 포함한다.
 *
 * 직선거리 기준이다 — 실측이 붙은 뒤의 합계는 `sumLegs` 를 쓴다.
 */
export function dayDistanceM(stops: Stop[], base?: LatLng | null): number | null {
  const sorted = sortStops(stops);
  if (sorted.length === 0) return null;
  const points: LatLng[] = sorted.map((s) => s.place.location);
  if (base) points.unshift(base);
  return Math.round(pathDistanceM(points));
}

/**
 * Day의 구간 목록(카드 사이에 "도보 12분"을 끼워 넣기 위한 값).
 * 전부 추정치로 만든다 — 실측은 `applyMeasuredLegs` 가 나중에 덮는다.
 */
export function routeLegs(
  stops: Stop[],
  base?: LatLng | null,
  mode: TravelMode = DEFAULT_TRAVEL_MODE,
): RouteLeg[] {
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
        minutes: estimateMinutes(distanceM, mode),
        mode,
        source: "estimate",
      });
    }
    prevPoint = stop.place.location;
    prevId = stop.id;
  }

  return legs;
}

/**
 * 구간 목록을 만들 때 Routes API 에 보낼 지점 목록.
 * 구간 순서와 **같은 순서**여야 한다 — 여기서 어긋나면 실측값이 엉뚱한 구간에 붙는다.
 */
export function routePoints(stops: Stop[], base?: LatLng | null): LatLng[] {
  const sorted = sortStops(stops);
  const points = sorted.map((s) => s.place.location);
  if (base) points.unshift(base);
  return points;
}

/**
 * 재어 온 값으로 추정치를 덮어쓴다. 개수가 맞지 않으면 **아무것도 덮지 않는다** —
 * 한 칸 밀린 실측값은 추정치보다 나쁘다(그럴듯하게 틀리므로 아무도 의심하지 않는다).
 */
export function applyMeasuredLegs(
  legs: RouteLeg[],
  measured: readonly MeasuredLeg[] | null | undefined,
): RouteLeg[] {
  if (!measured || measured.length !== legs.length) return legs;
  return legs.map((leg, i) => ({
    ...leg,
    distanceM: measured[i].distanceM,
    minutes: measured[i].minutes,
    source: "routes" as const,
  }));
}

export interface LegsTotal {
  distanceM: number;
  minutes: number;
  /** 한 구간이라도 추정치가 섞여 있으면 "estimate". 섞인 합계를 실측이라 부르지 않는다. */
  source: LegSource;
}

/** 구간 합계. 구간이 없으면 null(=적을 것이 없다). */
export function sumLegs(legs: readonly RouteLeg[]): LegsTotal | null {
  if (legs.length === 0) return null;
  return {
    distanceM: legs.reduce((a, l) => a + l.distanceM, 0),
    minutes: legs.reduce((a, l) => a + l.minutes, 0),
    source: legs.every((l) => l.source === "routes") ? "routes" : "estimate",
  };
}
