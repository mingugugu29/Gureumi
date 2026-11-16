// [여행루트] 여행 만들기에서 날짜별로 적은 "시간 + 장소" → 일정표 Day 의 방문지로. (2026-11-16 오너 요청)
//
// 흐름: 달력에서 날짜를 누름 → 팝업에서 "10:00 전주 한옥마을" 적기 → "일정표 만들기" →
//   편집기(초안 여행)가 열리면서 그날 Day 에 시간 순서대로 담긴다.
// 넘기는 길: 초안은 아직 DB 가 없어 주소(쿼리)로 넘어간다. 계획 목록까지 주소에 실으면 길어지므로
//   **이 탭의 sessionStorage** 에 둔다. 새로고침해도 다시 담기고(초안 편집기는 새로고침하면 처음 상태라서),
//   탭을 닫으면 사라진다. 다른 여행과 섞이지 않게 기간(start·end)이 같을 때만 쓴다.
// 순수함수 + 저장소는 주입(테스트에서 가짜 저장소).
import type { ActorRef, Trip } from "@/types";
import type { PlaceSelection } from "@/modules/location/geocode";
import { stopFromSearch } from "./placeFromSearch";
import { reindex } from "./sortKey";

export interface DraftPlan {
  id: string;
  /** `YYYY-MM-DD` */
  date: string;
  /** `HH:MM` */
  time: string;
  place: PlaceSelection;
}

export const DRAFT_PLANS_KEY = "gurumi:draft-plans";

/** 최대 개수 — 하루 12곳 × 여행 최대 일수 정도면 충분하다. 저장소가 무한히 커지지 않게. */
export const MAX_DRAFT_PLANS = 120;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTime(t: string): boolean {
  return TIME_RE.test(t);
}

/** 시간 순, 같은 시간이면 적은 순. */
export function sortPlans(plans: readonly DraftPlan[]): DraftPlan[] {
  return plans
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.date.localeCompare(b.p.date) || a.p.time.localeCompare(b.p.time) || a.i - b.i)
    .map(({ p }) => p);
}

/** 그날 마지막 시각 + 2시간(최대 21:00) — 팝업 시간칸 기본값. 첫 곳은 10:00. */
export function suggestNextTime(plans: readonly DraftPlan[], date: string): string {
  const times = plans.filter((p) => p.date === date).map((p) => p.time).sort();
  if (times.length === 0) return "10:00";
  const [h, m] = times[times.length - 1].split(":").map(Number);
  const next = Math.min(h + 2, 21);
  return `${String(next).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

interface Stored {
  start: string;
  end: string;
  plans: DraftPlan[];
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function saveDraftPlans(storage: StorageLike, start: string, end: string, plans: readonly DraftPlan[]): void {
  const kept = plans.filter((p) => p.date >= start && p.date <= end).slice(0, MAX_DRAFT_PLANS);
  if (kept.length === 0) storage.removeItem(DRAFT_PLANS_KEY);
  else storage.setItem(DRAFT_PLANS_KEY, JSON.stringify({ start, end, plans: kept } satisfies Stored));
}

/** 기간이 같을 때만 돌려준다. 모양이 이상하면 빈 배열(깨진 저장값으로 화면이 죽지 않게). */
export function readDraftPlans(storage: StorageLike, start: string, end: string): DraftPlan[] {
  let raw: string | null;
  try {
    raw = storage.getItem(DRAFT_PLANS_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as Partial<Stored>;
    if (v.start !== start || v.end !== end || !Array.isArray(v.plans)) return [];
    return v.plans.filter(
      (p): p is DraftPlan =>
        typeof p?.id === "string" &&
        typeof p.date === "string" &&
        p.date >= start &&
        p.date <= end &&
        typeof p.time === "string" &&
        isValidTime(p.time) &&
        typeof p.place?.location?.lat === "number" &&
        typeof p.place?.location?.lng === "number",
    );
  } catch {
    return [];
  }
}

/**
 * 초안 여행의 **빈** Day 에 그날 계획을 시간 순으로 담는다. 장소가 이미 있는 Day 는 건드리지 않는다
 * (편집기에서 이미 고친 걸 덮지 않게). 날짜가 맞는 Day 가 없으면 버린다.
 */
export function applyDraftPlans(
  trip: Trip,
  plans: readonly DraftPlan[],
  addedBy: ActorRef | null,
  newId: () => string = () => crypto.randomUUID(),
): Trip {
  if (plans.length === 0) return trip;
  const sorted = sortPlans(plans);
  return {
    ...trip,
    days: trip.days.map((day) => {
      if (day.stops.length > 0 || !day.date) return day;
      const mine = sorted.filter((p) => p.date === day.date);
      if (mine.length === 0) return day;
      const keys = reindex(mine.length);
      return {
        ...day,
        stops: mine.map((p, i) => ({
          ...stopFromSearch({ dayId: day.id, sortKey: keys[i], selection: p.place, addedBy, fallbackId: newId }),
          visitTime: p.time,
        })),
      };
    }),
  };
}
