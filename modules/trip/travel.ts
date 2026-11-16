// [여행루트] 이동수단과 이동시간 표기. (V6-a)
// 순수함수 — 단위 테스트 대상. UI·네트워크에 의존하지 않는다.
//
// 이 파일이 따로 있는 이유: "도보/차" 라는 개념과 "몇 분·몇 km로 적는다" 는 표기 규칙이
//   화면 여러 곳(구간 줄·요약 줄·토글)에서 똑같이 필요하다. 한 군데 두지 않으면
//   목록은 "도보 12분", 요약은 "12min" 처럼 금방 어긋난다.
import { estimateWalkMinutes } from "@/modules/geo/distance";

/** 이동수단. 기획서 §7 "Stop 간 이동시간/거리 (도보·차 토글)". */
export type TravelMode = "walk" | "drive";

export interface TravelModeSpec {
  id: TravelMode;
  label: string;
  emoji: string;
  /** Routes API 의 travelMode 값. */
  googleMode: "WALK" | "DRIVE";
}

export const TRAVEL_MODES: readonly TravelModeSpec[] = [
  { id: "walk", label: "도보", emoji: "🚶", googleMode: "WALK" },
  { id: "drive", label: "차", emoji: "🚗", googleMode: "DRIVE" },
] as const;

/**
 * 처음 보이는 이동수단은 도보다.
 * 여행 루트에서 하루 안의 이동은 대개 걸어 다니는 거리이고,
 * 차가 기본이면 "도보 3분"짜리 구간이 "차로 1분"으로 뭉개져 순서를 짤 근거가 사라진다.
 */
export const DEFAULT_TRAVEL_MODE: TravelMode = "walk";

export function travelModeSpec(mode: TravelMode): TravelModeSpec {
  const found = TRAVEL_MODES.find((m) => m.id === mode);
  if (!found) throw new Error(`알 수 없는 이동수단: ${mode}`);
  return found;
}

/**
 * 차 이동 추정: 직선거리에 우회계수 1.25, 시내 평균 21km/h(=350m/분).
 * 도보(보정 1.3 · 80m/분)는 `estimateWalkMinutes` 가 이미 갖고 있어 그걸 그대로 쓴다 —
 * 같은 상수를 두 군데 적어 두면 한쪽만 고쳐질 날이 온다.
 */
const DRIVE_DETOUR_FACTOR = 1.25;
const DRIVE_M_PER_MIN = 350;

/** 직선거리 → 예상 이동시간(분). 0m면 0분, 그 외에는 최소 1분. */
export function estimateMinutes(straightDistM: number, mode: TravelMode): number {
  if (straightDistM <= 0) return 0;
  if (mode === "walk") return Math.max(1, estimateWalkMinutes(straightDistM));
  const minutes = (straightDistM * DRIVE_DETOUR_FACTOR) / DRIVE_M_PER_MIN;
  return Math.max(1, Math.round(minutes));
}

/** 실제로 재어 온 한 구간(Routes API 응답에서 뽑은 값). */
export interface MeasuredLeg {
  distanceM: number;
  minutes: number;
}

/** 거리 표기. 1km 미만은 10m 단위로 끊는다 — "847m" 는 읽을 가치가 없는 정확도다. */
export function formatDistance(distanceM: number): string {
  // 995m 이상은 10m 단위로 반올림하면 1000m 가 되므로 km 로 넘긴다(Codex 2026-11-16).
  if (distanceM < 995) return `${Math.round(distanceM / 10) * 10}m`;
  return `${(distanceM / 1000).toFixed(1)}km`;
}

/** 시간 표기. 60분을 넘으면 "1시간 5분". */
export function formatDuration(minutes: number): string {
  if (minutes < 1) return "1분 이내";
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}
