// [여행루트] 날짜 범위 → Day 뼈대. (V2)
// 순수함수 — 단위 테스트 대상.
//
// 날짜는 전부 `YYYY-MM-DD` 문자열로 다루고, 계산은 UTC로만 한다.
//   로컬 타임존으로 Date를 만들면 자정 근처에서 하루가 밀린다(한국은 UTC+9).

/** 한 여행의 최대 일수. 실수로 100일짜리를 만들지 않게 하는 상한. */
export const MAX_TRIP_DAYS = 30;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

/** Day 하나의 뼈대(방문지는 아직 없음). */
export interface DaySkeleton {
  dayIndex: number;
  date: string;
}

function toUtcMs(date: string): number {
  if (!DATE_PATTERN.test(date)) {
    throw new Error(`날짜 형식이 올바르지 않습니다(YYYY-MM-DD): ${date}`);
  }
  const [y, m, d] = date.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  // Date.UTC는 2026-02-31 같은 값을 3월로 굴려버린다 → 되돌려 비교해 걸러낸다
  if (fromUtcMs(ms) !== date) {
    throw new Error(`존재하지 않는 날짜입니다: ${date}`);
  }
  return ms;
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** 시작일~종료일 일수(양끝 포함). 1박2일 → 2. */
export function dayCount(startDate: string, endDate: string): number {
  const start = toUtcMs(startDate);
  const end = toUtcMs(endDate);
  if (end < start) {
    throw new Error(`종료일이 시작일보다 앞섭니다(${startDate} ~ ${endDate})`);
  }
  return Math.round((end - start) / MS_PER_DAY) + 1;
}

/**
 * 날짜 범위로 Day 목록을 만든다. Day1부터 1씩 증가.
 * 하루짜리(= 데이트)면 Day가 1개 나온다 — v2는 이 둘을 구조로 구분하지 않는다.
 */
export function buildDaySkeleton(
  startDate: string,
  endDate: string,
): DaySkeleton[] {
  const count = dayCount(startDate, endDate);
  if (count > MAX_TRIP_DAYS) {
    throw new Error(
      `여행은 최대 ${MAX_TRIP_DAYS}일까지 만들 수 있습니다(요청: ${count}일)`,
    );
  }
  const start = toUtcMs(startDate);
  const days: DaySkeleton[] = [];
  for (let i = 0; i < count; i += 1) {
    days.push({ dayIndex: i + 1, date: fromUtcMs(start + i * MS_PER_DAY) });
  }
  return days;
}

/** dayIndex(1부터)에 해당하는 날짜. 범위를 벗어나면 null. */
export function dateOfDay(
  startDate: string,
  endDate: string,
  dayIndex: number,
): string | null {
  const count = dayCount(startDate, endDate);
  if (dayIndex < 1 || dayIndex > count) return null;
  return fromUtcMs(toUtcMs(startDate) + (dayIndex - 1) * MS_PER_DAY);
}
