// [동행] 여행지 특색 아이템 — 어느 지역인가 · 지금 띄울까 · 가방. 순수함수(단위 테스트 대상). (2026-11-13)
//
// 오너와 정한 것
//   · 여행 **첫날부터** 그 지역 아이템이 구르미 옆에 떠 있고, 그날 가방에 들어간다.
//     ("여행 시작하는 날 장착 또는 주변에 떠 있는 것")
//   · 같은 지역을 또 가면 **개수가 늘어난다**("부산 어묵 ×2") — 중복을 못 받는 아쉬움을 이렇게 푼다.
//     같은 여행은 몇 번 열어도 한 번만 센다(여행 키로 센다).
//   · 가방에서 하나를 골라 **여행이 없을 때도** 띄워 둘 수 있다. 여행 중에는 그 여행의 아이템이 먼저다.
//   · 안 가 본 지역은 가방에 "?" 로 보인다(도감처럼).
//
// 지역 판정은 여행의 **기준 위치(숙소·만나는 곳) 좌표**로 한다. 가까운 지역 중심에서 반경 안이면 그 지역,
//   아무 데도 아니면 "여행 기념 스탬프"(지역 없는 기본 아이템). 지어낸 지역을 붙이지 않는다.
import type { LatLng } from "@/types";
import { haversineM } from "@/modules/geo/distance";

export interface Souvenir {
  /** 지역 id — 가방 저장 키. 바꾸면 모은 게 사라지니 바꾸지 말 것. */
  id: string;
  region: string;
  name: string;
  emoji: string;
  center: LatLng;
  /** 이 반경(km) 안이면 그 지역. 도시 크기에 맞춰 대충 잡았다. */
  radiusKm: number;
}

export const SOUVENIRS: readonly Souvenir[] = [
  { id: "seoul", region: "서울", name: "남산 자물쇠", emoji: "🔒", center: { lat: 37.5665, lng: 126.978 }, radiusKm: 22 },
  { id: "incheon", region: "인천", name: "차이나타운 짜장면", emoji: "🍜", center: { lat: 37.4563, lng: 126.7052 }, radiusKm: 14 },
  { id: "chuncheon", region: "춘천", name: "닭갈비", emoji: "🍗", center: { lat: 37.8813, lng: 127.7298 }, radiusKm: 18 },
  { id: "gangneung", region: "강릉", name: "안목 커피", emoji: "☕", center: { lat: 37.7519, lng: 128.8761 }, radiusKm: 18 },
  { id: "sokcho", region: "속초", name: "오징어순대", emoji: "🦑", center: { lat: 38.207, lng: 128.5918 }, radiusKm: 15 },
  { id: "daejeon", region: "대전", name: "튀김소보로", emoji: "🥐", center: { lat: 36.3504, lng: 127.3845 }, radiusKm: 18 },
  { id: "jeonju", region: "전주", name: "비빔밥", emoji: "🍲", center: { lat: 35.8242, lng: 127.148 }, radiusKm: 15 },
  { id: "gwangju", region: "광주", name: "떡갈비", emoji: "🍖", center: { lat: 35.1595, lng: 126.8526 }, radiusKm: 16 },
  { id: "andong", region: "안동", name: "하회탈", emoji: "🎭", center: { lat: 36.5684, lng: 128.7294 }, radiusKm: 20 },
  { id: "daegu", region: "대구", name: "납작만두", emoji: "🥟", center: { lat: 35.8714, lng: 128.6014 }, radiusKm: 20 },
  { id: "gyeongju", region: "경주", name: "황남빵", emoji: "🍘", center: { lat: 35.8562, lng: 129.2247 }, radiusKm: 18 },
  { id: "busan", region: "부산", name: "어묵", emoji: "🍢", center: { lat: 35.1796, lng: 129.0756 }, radiusKm: 22 },
  { id: "yeosu", region: "여수", name: "밤바다 등대", emoji: "🗼", center: { lat: 34.7604, lng: 127.6622 }, radiusKm: 16 },
  { id: "jeju", region: "제주", name: "감귤", emoji: "🍊", center: { lat: 33.38, lng: 126.55 }, radiusKm: 60 },
];

/** 어느 지역에도 안 들 때 — 지역을 지어내지 않고 기념 스탬프를 준다. */
export const STAMP_SOUVENIR: Souvenir = {
  id: "stamp",
  region: "어디든",
  name: "여행 기념 스탬프",
  emoji: "📮",
  center: { lat: 0, lng: 0 },
  radiusKm: 0,
};

const ALL: readonly Souvenir[] = [...SOUVENIRS, STAMP_SOUVENIR];

export function souvenirById(id: string): Souvenir | null {
  return ALL.find((s) => s.id === id) ?? null;
}

/** 기준 위치 → 그 지역 아이템. 반경 안에서 **가장 가까운** 지역(겹치는 곳: 인천↔서울 등). */
export function souvenirFor(base: LatLng): Souvenir {
  let best: { s: Souvenir; d: number } | null = null;
  for (const s of SOUVENIRS) {
    const d = haversineM(base, s.center) / 1000;
    if (d <= s.radiusKm && (!best || d < best.d)) best = { s, d };
  }
  return best?.s ?? STAMP_SOUVENIR;
}

/**
 * 이 여행의 아이템을 지금 띄우고 가방에 넣을 때인가 — **첫날부터** 그렇다.
 * daysUntilStart: 출발까지 남은 날(0 = 오늘 출발, 음수 = 이미 떠남). 모르면 false.
 */
export function souvenirUnlocked(daysUntilStart: number | null): boolean {
  return daysUntilStart != null && daysUntilStart <= 0;
}

/** 지금 여행 중인가 — 그 여행의 아이템이 착용 아이템보다 먼저 뜬다. */
export function isTravelling(daysUntilStart: number | null, daysSinceEnd: number | null): boolean {
  return souvenirUnlocked(daysUntilStart) && (daysSinceEnd == null || daysSinceEnd <= 0);
}

// ── 가방 ──────────────────────────────────────────────────────────
// 이 브라우저에 저장한다(localStorage). 로그인이 생기면 서버로 옮길 자리.

export const BAG_STORAGE_KEY = "gurumi:bag:v1";
/** 여행 키는 지역당 이만큼만 기억한다 — 무한히 쌓이지 않게(넘으면 개수도 그 수에서 멈춘다). */
const TRIPS_PER_REGION_MAX = 99;

export interface GurumiBag {
  /** 지역 id → 그 지역 아이템을 받은 여행 키들(같은 여행 두 번 세지 않으려고). */
  items: Record<string, string[]>;
  /** 여행이 없을 때 띄워 둘 아이템. null = 안 띄움. */
  worn: string | null;
}

export const EMPTY_BAG: GurumiBag = { items: {}, worn: null };

/** 저장된 문자열 → 가방. 모양이 틀린 부분은 버리고 읽을 수 있는 것만 살린다(던지지 않는다). */
export function parseBag(raw: string | null): GurumiBag {
  if (!raw) return EMPTY_BAG;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object") return EMPTY_BAG;
    const v = value as { items?: unknown; worn?: unknown };
    const items: Record<string, string[]> = {};
    if (v.items && typeof v.items === "object" && !Array.isArray(v.items)) {
      for (const [id, trips] of Object.entries(v.items as Record<string, unknown>)) {
        if (!souvenirById(id) || !Array.isArray(trips)) continue;
        const keys = [...new Set(trips.filter((t): t is string => typeof t === "string" && t.length > 0 && t.length <= 300))];
        if (keys.length > 0) items[id] = keys.slice(0, TRIPS_PER_REGION_MAX);
      }
    }
    const worn = typeof v.worn === "string" && items[v.worn] ? v.worn : null;
    return { items, worn };
  } catch {
    return EMPTY_BAG;
  }
}

/** 이 여행으로 받은 아이템을 넣는다. 이미 센 여행이면 **같은 객체**를 돌려준다(저장할 필요 없음 신호). */
export function withSouvenir(bag: GurumiBag, souvenirId: string, tripKey: string): GurumiBag {
  const trips = bag.items[souvenirId] ?? [];
  if (trips.includes(tripKey) || trips.length >= TRIPS_PER_REGION_MAX) return bag;
  return { ...bag, items: { ...bag.items, [souvenirId]: [...trips, tripKey] } };
}

/** 착용 바꾸기. 가방에 없는 건 착용할 수 없다. 같은 걸 다시 고르면 벗는다. */
export function withWorn(bag: GurumiBag, souvenirId: string | null): GurumiBag {
  if (souvenirId == null || bag.worn === souvenirId) return { ...bag, worn: null };
  return bag.items[souvenirId] ? { ...bag, worn: souvenirId } : bag;
}

export function souvenirCount(bag: GurumiBag, souvenirId: string): number {
  return bag.items[souvenirId]?.length ?? 0;
}

/** 지금 구르미 옆에 띄울 것 — 여행 중이면 그 여행의 아이템, 아니면 착용한 것. */
export function floatingSouvenir(bag: GurumiBag, current: Souvenir | null, travelling: boolean): Souvenir | null {
  if (travelling && current) return current;
  return bag.worn ? souvenirById(bag.worn) : null;
}

/**
 * 가방에 적을 여행 키. 초안 여행은 기록 키가 JSON 이라 길 수 있다 → 길면 짧은 해시로.
 * (parseBag 이 300자 넘는 키를 버리므로, 그대로 두면 새로고침할 때마다 다시 세어 개수가 불어난다.)
 */
export function souvenirTripKey(key: string): string {
  if (key.length <= 100) return key;
  let h1 = 5381;
  let h2 = 52711;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    h1 = (h1 * 33) ^ c;
    h2 = (h2 * 33) ^ c;
  }
  return `h_${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}_${key.length}`;
}
