// [여행루트] 여행 화면 아래 탭 — 일정 / 지도 / 기록 / 일행. (v3-G, 2026-11-16)
// 순수함수 — 주소(?tab=)와 탭 값을 오간다. 화면은 components/trip/TripTabBar.tsx.
//
// 탭을 주소에 남기는 이유: 폰의 뒤로가기로 이전 탭에 돌아가고, 새로고침해도 보던 탭이 남게.
// 기본 탭(일정)은 주소에 적지 않는다 — 공유 링크가 깔끔하고, 예전 링크와도 같다.

export const TRIP_TABS = [
  { id: "plan", label: "일정", icon: "📋" },
  { id: "map", label: "지도", icon: "🗺️" },
  { id: "journal", label: "기록", icon: "📖" },
  { id: "party", label: "일행", icon: "👥" },
] as const;

export type TripTab = (typeof TRIP_TABS)[number]["id"];

export const DEFAULT_TRIP_TAB: TripTab = "plan";

const TAB_IDS: readonly string[] = TRIP_TABS.map((t) => t.id);

/** 주소의 tab 값(문자열·배열·없음)을 탭으로. 모르는 값은 기본 탭. */
export function parseTripTab(value: unknown): TripTab {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === "string" && TAB_IDS.includes(v) ? (v as TripTab) : DEFAULT_TRIP_TAB;
}

/**
 * 지금 주소의 쿼리(`?as=viewer&sky=rain` 등)는 그대로 두고 tab 만 바꾼 쿼리.
 * 기본 탭이면 tab 을 뺀다. 결과가 비면 "" (물음표 없음).
 */
export function searchWithTab(search: string, tab: TripTab): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (tab === DEFAULT_TRIP_TAB) params.delete("tab");
  else params.set("tab", tab);
  const s = params.toString();
  return s ? `?${s}` : "";
}
