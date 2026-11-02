// [여행루트] 방문지 정렬·이동(드래그). (V2)
// 순수함수 — 단위 테스트 대상. DB에 실제로 써야 하는 행만 updates로 돌려준다(쓰기 최소화).
import type { Stop } from "@/types";
import {
  canInsertBetween,
  reindex,
  sortKeyBetween,
  sortKeyForAppend,
} from "./sortKey";

/** DB에 반영해야 하는 정렬키 변경 1건. */
export interface StopOrderUpdate {
  id: string;
  sortKey: number;
}

export interface MoveResult {
  /** 이동이 반영된 새 목록(정렬 완료). */
  stops: Stop[];
  /**
   * 실제로 써야 하는 행.
   * 보통 1건(이동한 행)이고, 정렬키 간격이 바닥났을 때만 전체 재배치가 된다.
   */
  updates: StopOrderUpdate[];
}

/**
 * 표시 순서. 정렬키가 같을 수 있으므로(동시 삽입) id까지 2차 키로 써서
 * 누가 보든 같은 순서가 되게 한다.
 */
export function sortStops(stops: Stop[]): Stop[] {
  return [...stops].sort(
    (a, b) => a.sortKey - b.sortKey || a.id.localeCompare(b.id),
  );
}

/** 목록 맨 뒤에 새 방문지를 담을 때 쓸 정렬키. */
export function nextSortKey(stops: Stop[]): number {
  const sorted = sortStops(stops);
  const last = sorted.at(-1);
  return sortKeyForAppend(last ? last.sortKey : null);
}

/** 이 장소가 이미 담겨 있는가(중복 담기 UI 안내용). */
export function findByPlaceId(stops: Stop[], placeId: string): Stop | null {
  return stops.find((s) => s.place.placeId === placeId) ?? null;
}

/**
 * stopId를 toIndex 위치로 옮긴다. toIndex는 **이동 후 최종 목록**에서의 0-based 위치.
 * 범위를 벗어나면 양끝으로 맞춘다. 없는 id면 아무것도 하지 않는다.
 */
export function moveStop(
  stops: Stop[],
  stopId: string,
  toIndex: number,
): MoveResult {
  const sorted = sortStops(stops);
  const fromIndex = sorted.findIndex((s) => s.id === stopId);
  if (fromIndex === -1) return { stops: sorted, updates: [] };

  const target = sorted[fromIndex];
  const without = sorted.filter((_, i) => i !== fromIndex);
  const to = Math.max(0, Math.min(toIndex, without.length));

  // 제자리면 쓸 게 없다
  if (to === fromIndex) return { stops: sorted, updates: [] };

  const before = without[to - 1]?.sortKey ?? null;
  const after = without[to]?.sortKey ?? null;

  if (canInsertBetween(before, after)) {
    const moved: Stop = { ...target, sortKey: sortKeyBetween(before, after) };
    const next = [...without.slice(0, to), moved, ...without.slice(to)];
    return { stops: next, updates: [{ id: moved.id, sortKey: moved.sortKey }] };
  }

  // 간격 소진 — 전체를 균등하게 다시 벌린다(드물게 발생)
  const order = [...without.slice(0, to), target, ...without.slice(to)];
  const keys = reindex(order.length);
  const next = order.map((s, i) => ({ ...s, sortKey: keys[i] }));
  const updates = next
    .filter((s, i) => s.sortKey !== order[i].sortKey)
    .map((s) => ({ id: s.id, sortKey: s.sortKey }));
  return { stops: next, updates };
}
