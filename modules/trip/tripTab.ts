// [여행루트] 여행 화면 아래 탭 — 일정 / 일행 / 커뮤니티. (v3-G, 2026-11-16)
// 순수함수 — 주소(?tab=)와 탭 값을 오간다. 화면은 components/trip/TripTabBar.tsx.
//
// 탭을 주소에 남기는 이유: 폰의 뒤로가기로 이전 탭에 돌아가고, 새로고침해도 보던 탭이 남게.
// 기본 탭(일정)은 주소에 적지 않는다 — 공유 링크가 깔끔하고, 예전 링크와도 같다.
//
// 2026-11-16 오너: "지도랑 일정은 같이 있어야" → 지도 탭을 없애고 일정 탭 안에 지도+목록.
//   예전 링크(?tab=map)는 일정으로 연다. 커뮤니티 탭은 자리만 먼저(기능은 단계 F).
// 2026-11-18 오너: "기록이랑 일행은 합쳐도" → 기록 탭을 일행 탭 안으로(일행·코멘트·기록 한 화면).
//   예전 링크(?tab=journal)는 일행으로 연다. 비는 칸에는 탭바 맨 끝 "내 정보"(탭이 아니라 /me 링크)가 들어간다.

export const TRIP_TABS = [
  { id: "plan", label: "일정" },
  { id: "party", label: "일행" },
  { id: "community", label: "커뮤니티" },
] as const;

export type TripTab = (typeof TRIP_TABS)[number]["id"];

export const DEFAULT_TRIP_TAB: TripTab = "plan";

const TAB_IDS: readonly string[] = TRIP_TABS.map((t) => t.id);

/** 없어진 탭 이름 → 지금 탭. 예전에 공유한 링크가 엉뚱한 곳으로 가지 않게. */
const RENAMED: Record<string, TripTab> = { map: "plan", journal: "party" };

/** 주소의 tab 값(문자열·배열·없음)을 탭으로. 모르는 값은 기본 탭. */
export function parseTripTab(value: unknown): TripTab {
  const v = Array.isArray(value) ? value[0] : value;
  if (typeof v !== "string") return DEFAULT_TRIP_TAB;
  if (TAB_IDS.includes(v)) return v as TripTab;
  return RENAMED[v] ?? DEFAULT_TRIP_TAB;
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
