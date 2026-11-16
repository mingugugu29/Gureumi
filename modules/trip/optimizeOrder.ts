// [여행루트] 최단거리로 정리 — Day 방문 순서를 총 이동거리가 가장 짧은 순서로. (v3-A, 2026-11-16)
// 순수함수 — 단위 테스트 대상. 네트워크·UI 에 의존하지 않는다.
//
// 오너 결정(2026-11-16): 제안·비교 화면 없이 버튼 한 번에 **바로** 바꾼다. 되돌리기는 화면 쪽이 한 번 제공.
//
// 거리 기준은 **직선거리(Haversine)** 다. Google 은 한국에서 도보·차 경로를 주지 않으므로
//   (Routes coverage KR = "—") 실측으로 최적화할 방법이 없다. 화면에도 "직선거리 기준"이라고 적는다.
//
// 시작점
//   - 숙소(Trip.base)가 있으면 숙소에서 출발한다 → 모든 방문지의 순서를 바꿀 수 있다.
//   - 없으면 **지금 첫 방문지를 고정**하고 나머지만 바꾼다(출발지를 우리가 정해 버리지 않게).
//   끝점은 자유다(숙소로 돌아오는 구간은 계산하지 않는다 — 기존 dayDistanceM 과 같은 기준).
//
// 알고리즘
//   - 바꿀 곳이 EXACT_LIMIT 이하: 완전탐색 + 가지치기(지금까지의 최단보다 길어지면 그 가지를 버린다).
//   - 그보다 많으면: 최근접 이웃으로 시작 → 2-opt 로 개선. 최적은 보장하지 않는다.
//   어느 쪽이든 **지금 순서보다 짧을 때만** 바꾼다. 같으면 지금 순서를 지킨다.
import type { LatLng, Stop } from "@/types";
import { haversineM } from "@/modules/geo/distance";
import { sortStops } from "./reorder";
import { reindex } from "./sortKey";
import { formatDistance } from "./travel";

/** 완전탐색할 최대 방문지 수. 8! = 40,320 경로 — 가지치기 포함 수 ms 안쪽. */
export const EXACT_LIMIT = 8;

/** 이만큼(m) 이상 줄어야 "바뀌었다"고 본다. 부동소수점 오차로 순서가 흔들리지 않게. */
export const MIN_IMPROVEMENT_M = 1;

export interface OptimizeResult {
  /** 정리된 순서(정렬키까지 다시 매긴 Stop). 바뀌지 않았으면 원래 순서 그대로. */
  stops: Stop[];
  /** 정리 전·후 총 직선거리(m, 반올림 전 원값). 방문지가 없으면 0. */
  beforeM: number;
  afterM: number;
  /** 실제로 순서가 바뀌었는가. false 면 "이미 최단거리 순서예요". */
  changed: boolean;
  /** 최적이 보장되는 계산이었는가(완전탐색). 휴리스틱이면 false. */
  exact: boolean;
}

/**
 * 줄어든 거리 안내 문구. 전·후를 km 로 반올림하면 "1.2km → 1.2km" 처럼 똑같아 보일 수 있어서
 *   (2026-11-16 미리보기 QA) 줄어든 양을 따로 적는다. 10m 미만은 반올림하면 0m 가 되므로 "10m 미만".
 */
export function formatSaving(beforeM: number, afterM: number): string | null {
  const saved = beforeM - afterM;
  // 줄지 않았으면 문구 없음 — 화면은 MIN_IMPROVEMENT_M 로 이미 막지만 직접 호출에도 안전하게(Codex 2026-11-16)
  if (!(saved >= MIN_IMPROVEMENT_M)) return null;
  return saved < 10 ? "10m 미만 줄었어요" : `${formatDistance(saved)} 줄었어요`;
}

/** 지점 배열을 순서대로 이은 총거리(m). */
function pathLength(points: readonly LatLng[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) sum += haversineM(points[i - 1], points[i]);
  return sum;
}

/**
 * 시작점 start 에서 출발해 movable 을 모두 한 번씩 들르는 최단 순서(인덱스).
 * 완전탐색 + 가지치기. 처음 찾는 해가 "지금 순서"라서, 같은 거리면 지금 순서가 남는다.
 */
function exactOrder(start: LatLng, movable: readonly LatLng[]): number[] {
  const n = movable.length;
  const dist = (a: LatLng, b: LatLng) => haversineM(a, b);
  const fromStart = movable.map((p) => dist(start, p));
  const between = movable.map((a) => movable.map((b) => dist(a, b)));

  let best = [...Array(n).keys()];
  let bestLen = fromStart[0] + best.slice(1).reduce((s, v, i) => s + between[best[i]][v], 0);

  const used = new Array<boolean>(n).fill(false);
  const path: number[] = [];

  function dfs(len: number) {
    if (len >= bestLen) return; // 이미 더 길다 — 같은 길이도 버려 지금 순서를 지킨다
    if (path.length === n) {
      bestLen = len;
      best = [...path];
      return;
    }
    const last = path.at(-1);
    for (let i = 0; i < n; i += 1) {
      if (used[i]) continue;
      used[i] = true;
      path.push(i);
      dfs(len + (last === undefined ? fromStart[i] : between[last][i]));
      path.pop();
      used[i] = false;
    }
  }
  dfs(0);
  return best;
}

/** 최근접 이웃 → 2-opt. 시작점은 고정, 끝은 열린 경로. */
function heuristicOrder(start: LatLng, movable: readonly LatLng[]): number[] {
  const n = movable.length;
  const left = new Set<number>(movable.keys());
  const order: number[] = [];
  let cur = start;
  while (left.size > 0) {
    let pick = -1;
    let pickD = Infinity;
    for (const i of left) {
      const d = haversineM(cur, movable[i]);
      if (d < pickD) {
        pickD = d;
        pick = i;
      }
    }
    order.push(pick);
    left.delete(pick);
    cur = movable[pick];
  }

  // 2-opt: pts[0] 은 시작점(고정). 구간 [i..j] 를 뒤집어 짧아지면 받아들인다.
  const pts = () => [start, ...order.map((i) => movable[i])];
  let improved = true;
  let guard = 0;
  while (improved && guard < 1000) {
    improved = false;
    guard += 1;
    const p = pts();
    for (let i = 1; i < n; i += 1) {
      for (let j = i + 1; j <= n; j += 1) {
        const before =
          haversineM(p[i - 1], p[i]) + (j < n ? haversineM(p[j], p[j + 1]) : 0);
        const after =
          haversineM(p[i - 1], p[j]) + (j < n ? haversineM(p[i], p[j + 1]) : 0);
        if (after + 1e-9 < before) {
          // order 는 p 에서 한 칸 밀려 있다(p[k] = movable[order[k-1]])
          const seg = order.slice(i - 1, j).reverse();
          order.splice(i - 1, j - i + 1, ...seg);
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }
  return order;
}

/**
 * Day 의 방문지를 최단 직선거리 순서로 정리한다.
 * 0~1곳(숙소 없으면 2곳까지)은 바꿀 것이 없으므로 그대로 돌려준다.
 */
export function optimizeOrder(stops: readonly Stop[], base?: LatLng | null): OptimizeResult {
  const sorted = sortStops([...stops]);
  const points = sorted.map((s) => s.place.location);
  const beforeM = pathLength(base ? [base, ...points] : points);

  const fixedFirst = !base;
  const start = base ?? points[0];
  const movableStops = fixedFirst ? sorted.slice(1) : sorted;
  const unchanged: OptimizeResult = {
    stops: sorted,
    beforeM,
    afterM: beforeM,
    changed: false,
    exact: true,
  };
  if (!start || movableStops.length < 2) return unchanged;

  const movable = movableStops.map((s) => s.place.location);
  const exact = movable.length <= EXACT_LIMIT;
  const idx = exact ? exactOrder(start, movable) : heuristicOrder(start, movable);
  const reordered = [...(fixedFirst ? [sorted[0]] : []), ...idx.map((i) => movableStops[i])];
  const afterM = pathLength(
    base ? [base, ...reordered.map((s) => s.place.location)] : reordered.map((s) => s.place.location),
  );

  if (beforeM - afterM < MIN_IMPROVEMENT_M) return { ...unchanged, exact };

  const keys = reindex(reordered.length);
  return {
    stops: reordered.map((s, i) => ({ ...s, sortKey: keys[i] })),
    beforeM,
    afterM,
    changed: true,
    exact,
  };
}
