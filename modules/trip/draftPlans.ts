// [여행루트] 여행 만들기에서 날짜별로 적은 "시간 + 장소" → 일정표 Day 의 방문지로. (2026-11-16 오너 요청)
//
// 흐름: 달력에서 날짜를 누름 → 팝업에서 "10:00 전주 한옥마을" 적기 → "일정표 만들기" →
//   편집기(초안 여행)가 열리면서 그날 Day 에 시간 순서대로 담긴다.
// 넘기는 길: 초안은 아직 DB 가 없어 주소(쿼리)로 넘어간다. 계획 목록까지 주소에 실으면 길어지므로
//   **이 탭의 sessionStorage** 에 둔다. 새로고침해도 다시 담기고(초안 편집기는 새로고침하면 처음 상태라서),
//   탭을 닫으면 사라진다. 다른 여행과 섞이지 않게 기간(start·end)이 같을 때만 쓴다.
// 순수함수 + 저장소는 주입(테스트에서 가짜 저장소).
import type { ActorRef, LatLng, Trip } from "@/types";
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

/** 어느 초안의 계획인지 — 기간만으로는 같은 날짜의 다른 여행과 섞인다(Codex 검증). 여행지 좌표까지 맞춘다. */
export function draftIdentity(start: string, end: string, base: LatLng | null): string {
  // 6자리 — draftToQuery 가 주소에 싣는 자리수와 같아야 왕복 뒤에도 같은 값이 된다(5자리면 반올림 경계에서 어긋난다, Codex)
  return `${start}~${end}@${base ? `${base.lat.toFixed(6)},${base.lng.toFixed(6)}` : "-"}`;
}

interface Stored {
  owner: string;
  plans: DraftPlan[];
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number): string | undefined =>
  typeof v === "string" && v.length <= max ? v : undefined;

/**
 * 저장소에서 읽은 값 하나를 계획으로 — 아니면 null.
 * 저장소는 누구나 고칠 수 있는 곳이라 **모양·범위를 다 본다**(NaN·범위 밖 좌표, 지나치게 긴 글, 이상한 types).
 * 알려진 칸만 새로 만들어 돌려준다 — 덤으로 붙은 칸이 Stop 으로 흘러가지 않게.
 */
export function sanitizePlan(v: unknown): DraftPlan | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Record<string, unknown>;
  const place = p.place as Record<string, unknown> | undefined;
  const loc = place?.location as Record<string, unknown> | undefined;
  const lat = loc?.lat;
  const lng = loc?.lng;
  if (typeof p.id !== "string" || p.id.length > 100) return null;
  if (typeof p.date !== "string" || !DATE_RE.test(p.date)) return null;
  if (typeof p.time !== "string" || !isValidTime(p.time)) return null;
  if (typeof lat !== "number" || !Number.isFinite(lat) || lat < -90 || lat > 90) return null;
  if (typeof lng !== "number" || !Number.isFinite(lng) || lng < -180 || lng > 180) return null;
  const formattedAddress = str(place?.formattedAddress, 300) ?? "";
  const displayName = str(place?.displayName, 200);
  if (!formattedAddress && !displayName) return null;
  const types = Array.isArray(place?.types) && place.types.every((t) => typeof t === "string" && t.length <= 60)
    ? (place.types as string[]).slice(0, 20)
    : undefined;
  return {
    id: p.id,
    date: p.date,
    time: p.time,
    place: {
      location: { lat, lng },
      formattedAddress,
      ...(displayName ? { displayName } : {}),
      ...(str(place?.placeId, 300) ? { placeId: str(place?.placeId, 300) } : {}),
      ...(types ? { types } : {}),
      ...(str(place?.primaryType, 60) ? { primaryType: str(place?.primaryType, 60) } : {}),
    },
  };
}

export function saveDraftPlans(
  storage: StorageLike,
  start: string,
  end: string,
  base: LatLng | null,
  plans: readonly DraftPlan[],
): void {
  // 쓸 때도 거른다 — 잘못된 값이 다음 읽기까지 저장소에 남지 않게(Codex)
  const kept = plans
    .map(sanitizePlan)
    .filter((p): p is DraftPlan => p !== null && p.date >= start && p.date <= end)
    .slice(0, MAX_DRAFT_PLANS);
  if (kept.length === 0) storage.removeItem(DRAFT_PLANS_KEY);
  else
    storage.setItem(
      DRAFT_PLANS_KEY,
      JSON.stringify({ owner: draftIdentity(start, end, base), plans: kept } satisfies Stored),
    );
}

/** 같은 초안(기간 + 여행지)일 때만 돌려준다. 이상한 값은 버린다(깨진 저장값으로 화면이 죽지 않게). */
export function readDraftPlans(
  storage: StorageLike,
  start: string,
  end: string,
  base: LatLng | null,
): DraftPlan[] {
  let raw: string | null;
  try {
    raw = storage.getItem(DRAFT_PLANS_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as Partial<Stored>;
    if (v.owner !== draftIdentity(start, end, base) || !Array.isArray(v.plans)) return [];
    return v.plans
      .slice(0, MAX_DRAFT_PLANS)
      .map(sanitizePlan)
      .filter((p): p is DraftPlan => p !== null && p.date >= start && p.date <= end);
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
