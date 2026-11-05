// [여행루트] Google Routes API(computeRoutes) 요청 조립 / 응답 해석. (V6-a)
// 순수함수 — 네트워크를 타지 않으므로 단위 테스트로 전부 덮는다.
// 실제 호출은 서버 라우트 `app/api/trip/travel/route.ts` 가 한다(키는 서버에만 둔다).
//
// 💰 비용 규칙 (기획서 §8-2)
//   - **Day당 1콜.** 방문지마다 부르지 않고 중간 지점(intermediates)으로 묶는다.
//   - FieldMask 는 거리·시간만. `routes.legs.steps.*` 같은 걸 더 받으면 등급이 올라간다.
//   - `optimizeWaypointOrder`(순서 최적화)는 쓰지 않는다 — 상위 등급 과금이고,
//     애초에 순서는 일행이 정하는 것이다(우리가 바꿔 버리면 드래그가 무의미해진다).
//   - DRIVE 는 `TRAFFIC_UNAWARE` 로 고정. 실시간 교통(TRAFFIC_AWARE)은 상위 등급이다.
import type { LatLng } from "@/types";
import { travelModeSpec, type MeasuredLeg, type TravelMode } from "./travel";

export const COMPUTE_ROUTES_URL =
  "https://routes.googleapis.com/directions/v2:computeRoutes";

/** 거리·시간만. 늘리기 전에 §8-2 를 다시 읽을 것. */
export const ROUTES_FIELD_MASK =
  "routes.distanceMeters,routes.duration,routes.legs.distanceMeters,routes.legs.duration";

/**
 * 한 번에 보낼 수 있는 지점 수 상한(출발·도착 포함).
 * Routes API 는 중간 지점을 25개까지 받는다 — 여유를 두고 25지점에서 끊는다.
 * 넘으면 실측을 포기하고 추정치를 그대로 쓴다(한 Day에 25곳은 현실적으로 없다).
 */
export const MAX_ROUTE_POINTS = 25;

function waypoint(p: LatLng) {
  return { location: { latLng: { latitude: p.lat, longitude: p.lng } } };
}

/**
 * computeRoutes 요청 본문. points 는 **구간 순서 그대로** 와야 한다.
 * 지점이 2개 미만이면 구간이 없으므로 null — 호출부가 호출 자체를 건너뛴다.
 */
export function buildComputeRoutesBody(
  points: readonly LatLng[],
  mode: TravelMode,
): Record<string, unknown> | null {
  if (points.length < 2 || points.length > MAX_ROUTE_POINTS) return null;

  const spec = travelModeSpec(mode);
  const body: Record<string, unknown> = {
    origin: waypoint(points[0]),
    destination: waypoint(points[points.length - 1]),
    travelMode: spec.googleMode,
    languageCode: "ko",
    units: "METRIC",
    computeAlternativeRoutes: false,
  };

  const middle = points.slice(1, -1);
  if (middle.length > 0) body.intermediates = middle.map(waypoint);

  // routingPreference 는 자동차 계열에만 허용된다 — 도보에 넣으면 400 이 난다.
  if (spec.googleMode === "DRIVE") body.routingPreference = "TRAFFIC_UNAWARE";

  return body;
}

/** `"123s"` / `"123.4s"` → 초. 해석 불가면 null. */
export function parseDurationSeconds(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const m = /^(\d+(?:\.\d+)?)s$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]);
}

interface ComputeRoutesResponse {
  routes?: {
    distanceMeters?: number;
    duration?: string;
    legs?: { distanceMeters?: number; duration?: string }[];
  }[];
}

export type ParseResult =
  | { ok: true; legs: MeasuredLeg[] }
  | { ok: false; note: string };

/**
 * 응답에서 구간별 거리·시간을 뽑는다.
 * @param expectedLegs 기대하는 구간 수(= 지점 수 - 1). 개수가 다르면 실패로 처리한다 —
 *   한 칸 밀린 값을 화면에 붙이면 그럴듯하게 틀린다.
 */
export function parseComputeRoutes(
  json: unknown,
  expectedLegs: number,
): ParseResult {
  const route = (json as ComputeRoutesResponse)?.routes?.[0];
  if (!route) {
    return { ok: false, note: "경로를 찾지 못했습니다(추정치를 그대로 씁니다)." };
  }

  const legs = route.legs ?? [];
  if (legs.length !== expectedLegs) {
    return {
      ok: false,
      note: `구간 수가 맞지 않습니다(${legs.length}/${expectedLegs}) — 추정치를 그대로 씁니다.`,
    };
  }

  const out: MeasuredLeg[] = [];
  for (const leg of legs) {
    const seconds = parseDurationSeconds(leg.duration);
    // 거리 0m(같은 자리)·0초는 정상이다. 없는 값(undefined)만 실패로 본다.
    if (seconds === null || typeof leg.distanceMeters !== "number") {
      return { ok: false, note: "구간 값을 해석할 수 없습니다 — 추정치를 그대로 씁니다." };
    }
    out.push({
      distanceM: Math.round(leg.distanceMeters),
      // 0초가 아니면 최소 1분. "0분"은 읽는 사람에게 아무 정보가 아니다.
      minutes: seconds <= 0 ? 0 : Math.max(1, Math.round(seconds / 60)),
    });
  }

  return { ok: true, legs: out };
}
