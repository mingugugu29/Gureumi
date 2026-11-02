// [여행루트] 방문지 순서 키 (fractional index). (V2)
// 순수함수 — 단위 테스트 대상.
//
// 왜 소수인가:
//   정수 인덱스(0,1,2…)로 순서를 매기면 중간에 하나 끼울 때 뒤쪽 행을 전부 다시 써야 한다.
//   일행 둘이 동시에 드래그하면 서로의 변경을 덮어쓴다.
//   소수를 쓰면 "1과 2 사이"=1.5 한 행만 쓰면 되므로 남이 건드린 행과 충돌하지 않는다.
//
// 한계:
//   같은 자리에 계속 끼워 넣으면 간격이 절반씩 줄어 결국 부동소수점 정밀도가 바닥난다.
//   그 전에 needsReindex() 가 true 를 돌려주고, 호출부가 reindex() 로 전체를 다시 벌린다.

/** 맨 뒤에 덧붙일 때의 간격. 넉넉히 벌려 둬야 중간 삽입 여유가 생긴다. */
export const SORT_KEY_STEP = 1024;

/**
 * 두 키 사이에 더 끼워 넣을 수 없다고 판단하는 최소 간격.
 * 1e-6 이면 1024 간격에서 약 30회 연속 중간삽입까지 버틴다(2^30 ≈ 1e9).
 */
export const MIN_SORT_KEY_GAP = 1e-6;

/** before/after 사이에 새 키를 만들 수 있는가. false면 reindex()가 필요하다. */
export function canInsertBetween(
  before: number | null,
  after: number | null,
): boolean {
  if (before === null && after === null) return true;
  if (before === null) return (after as number) > MIN_SORT_KEY_GAP;
  if (after === null) return true;
  return after - before > MIN_SORT_KEY_GAP;
}

/** canInsertBetween()이 false인 상황인가 — 호출부 가독성용 반대 표현. */
export function needsReindex(
  before: number | null,
  after: number | null,
): boolean {
  return !canInsertBetween(before, after);
}

/**
 * before와 after 사이에 들어갈 새 정렬키.
 * - 둘 다 null(빈 목록) → SORT_KEY_STEP
 * - before만 null(맨 앞) → after의 절반
 * - after만 null(맨 뒤)  → before + STEP
 *
 * 끼워 넣을 자리가 없으면 던진다. 호출부는 canInsertBetween()으로 먼저 확인하거나
 * reorder.ts 의 moveStop()처럼 reindex 폴백을 갖춰야 한다.
 */
export function sortKeyBetween(
  before: number | null,
  after: number | null,
): number {
  if (!canInsertBetween(before, after)) {
    throw new Error(
      `정렬키 간격이 부족합니다(before=${before}, after=${after}). reindex가 필요합니다.`,
    );
  }
  if (before === null && after === null) return SORT_KEY_STEP;
  if (before === null) return (after as number) / 2;
  if (after === null) return before + SORT_KEY_STEP;
  return (before + after) / 2;
}

/** 목록 맨 뒤에 덧붙일 키. lastKey가 null이면 첫 항목. */
export function sortKeyForAppend(lastKey: number | null): number {
  return sortKeyBetween(lastKey, null);
}

/** n개 항목에 균등하게 다시 매긴 정렬키 목록(STEP, 2·STEP, …). */
export function reindex(count: number): number[] {
  const keys: number[] = [];
  for (let i = 1; i <= count; i += 1) keys.push(i * SORT_KEY_STEP);
  return keys;
}
