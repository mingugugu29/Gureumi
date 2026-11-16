// [여행루트] 여행 만들기 달력 — 달 칸 만들기 · 기간 고르기. (2026-11-16 오너: "여행 날짜는 달력에서 바로")
// 순수함수 — 날짜는 전부 `YYYY-MM-DD` 문자열로 다룬다(시간대 때문에 Date 객체를 오래 들고 다니지 않는다).

export interface CalendarCell {
  iso: string;
  day: number;
  /** 보고 있는 달의 날인가(앞뒤 달의 날은 흐리게) */
  inMonth: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function toIso(year: number, month0: number, day: number): string {
  const d = new Date(Date.UTC(year, month0, day));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 일요일부터 시작하는 주 단위 칸(늘 6주 = 42칸 — 달마다 높이가 출렁이지 않게). */
export function monthGrid(year: number, month0: number): CalendarCell[][] {
  const first = new Date(Date.UTC(year, month0, 1)).getUTCDay(); // 0=일
  const cells: CalendarCell[] = Array.from({ length: 42 }, (_, i) => {
    const iso = toIso(year, month0, 1 - first + i);
    const [y, m, d] = iso.split("-").map(Number);
    return { iso, day: d, inMonth: y === year && m - 1 === month0 };
  });
  return Array.from({ length: 6 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** 달 넘기기. */
export function addMonths(year: number, month0: number, delta: number): { year: number; month0: number } {
  const t = year * 12 + month0 + delta;
  return { year: Math.floor(t / 12), month0: ((t % 12) + 12) % 12 };
}

export interface DateRange {
  start: string;
  end: string;
}

/**
 * 기간 고르기 — 첫 탭은 시작일, 둘째 탭은 종료일.
 *   - 시작만 있는데 그보다 앞을 누르면 그 날이 새 시작일
 *   - 같은 날을 두 번 누르면 당일치기
 *   - 기간이 이미 다 정해졌으면 새로 시작(여기 오는 건 "기간 다시 고르기"를 누른 뒤뿐 — 화면이 막는다)
 */
export function pickRange(range: DateRange, clicked: string): DateRange {
  if (!range.start || range.end) return { start: clicked, end: "" };
  if (clicked < range.start) return { start: clicked, end: "" };
  return { start: range.start, end: clicked };
}

export function inRange(iso: string, range: DateRange): boolean {
  if (!range.start) return false;
  if (!range.end) return iso === range.start;
  return iso >= range.start && iso <= range.end;
}

/** 한국어 요일 한 글자. */
export function weekdayKo(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return "일월화수목금토"[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
