// [여행루트] 추천 받기(밥·카페·놀거리·랜덤) + Day 루트 자동 채우기. (v3-H, 2026-11-16)
// 순수함수 — 후보(Place) 목록을 받아 고르기만 한다. 네트워크는 화면 쪽(useRecommendations)이 한다.
//
// 오너 결정(11-16)
//   - 추천 받기를 누르면 🍚 밥 / ☕ 카페 / 🎡 놀거리 / 🎲 랜덤 중 고른다.
//   - 루트 추천 = Day 마다 자동 채우기. 기본 구성 밥·놀거리·카페·놀거리·밥.
// Codex 계획 검증(0-4) 반영
//   - 채우기는 **처음 중심 한 번의 검색 결과 안에서** 이어 붙인다(곳마다 새로 검색하지 않는다 → 3콜 예산).
//   - 이미 담긴 place_id·같은 이름(체인 지점) 제외, 후보가 모자라면 채운 만큼만 + 몇 곳 모자란지 알린다.
//   - 최단거리 정리(optimizeOrder)는 쓰지 않는다 — 밥 시간 순서가 섞인다.
//   - 랜덤 = 후보가 있는 분류 중 무작위 → 그 분류 상위 5곳 중 무작위.
import type { ActorRef, CourseCategory, LatLng, Place, Stop } from "@/types";
import { haversineM } from "@/modules/geo/distance";
import type { TravelMode } from "@/modules/trip/travel";

export type PickKind = CourseCategory | "random";

export type CandidatesByCategory = Record<CourseCategory, Place[]>;

/** 루트 자동 채우기 기본 구성 — 점심·놀거리·카페·놀거리·저녁. */
export const DEFAULT_SLOTS: readonly CourseCategory[] = [
  "restaurant",
  "activity",
  "cafe",
  "activity",
  "restaurant",
];

/**
 * 추천 반경 선택지(2026-11-17 오너). 뚜벅이는 걸어갈 만한 거리, 자차는 차로 움직일 거리.
 * 이동수단(walk/drive)은 일정의 이동시간 토글과 같은 값을 쓴다 — 추천과 일정이 서로 다른 수단을 가정하지 않게.
 */
export const RADIUS_OPTIONS: Readonly<Record<TravelMode, readonly number[]>> = {
  walk: [500, 1000, 2000],
  drive: [3000, 5000, 10000, 20000],
};

/** 이동수단마다 처음 고른 반경. */
export const DEFAULT_RADIUS: Readonly<Record<TravelMode, number>> = { walk: 1000, drive: 5000 };

/** 거리 감점의 기준 반경 — 이 반경에서 1km 당 0.4점(예전 2km 고정일 때와 같은 값). */
export const BASE_RADIUS_M = 2000;

/** 이동수단을 바꿨을 때의 반경 — 지금 반경이 그 수단 목록에 있으면 그대로, 없으면 그 수단 기본값. */
export function radiusForMode(mode: TravelMode, current: number): number {
  return RADIUS_OPTIONS[mode].includes(current) ? current : DEFAULT_RADIUS[mode];
}

/** 화면 표시용: 500 → "500m", 1000 → "1km", 2500 → "2.5km". */
export function formatRadius(m: number): string {
  return m < 1000 ? `${m}m` : `${Number((m / 1000).toFixed(1))}km`;
}

/** 랜덤·한 곳 고르기에서 보는 상위 후보 수. */
export const TOP_N = 5;

/** 이름 비교용 — 공백·지점명 꼬리("○○점")를 떼어 같은 체인을 한 곳으로 본다. */
export function nameKey(name: string | undefined): string {
  if (!name) return "";
  // 띄어 쓴 **마지막 낱말**이 "○○점"이면 지점명으로 보고 뗀다("스타벅스 전주한옥마을점" → "스타벅스").
  //   붙여 쓴 이름("본점칼국수")·한 낱말 이름은 건드리지 않는다 — 이름 전체가 지워지면 안 된다.
  const words = name.trim().replace(/\s*[(（][^)）]*[)）]$/, "").split(/\s+/);
  if (words.length > 1 && /점$/.test(words[words.length - 1])) words.pop();
  return words.join("").toLowerCase();
}

/**
 * 품질 점수 — 평점 × 리뷰 수(로그) − 거리. 평점이 없으면 보통(3.8)으로 본다.
 * 리뷰 수를 로그로 넣는 이유: 리뷰 3개짜리 5.0 이 리뷰 3천 개짜리 4.5 를 이기지 않게.
 * 거리 감점은 **고른 반경에 비례**한다 — 20km 를 고른 사람에게 10km 는 "멀다"가 아니다.
 *   반경 2km 에서 1km 당 0.4점(예전과 같음), 20km 에서는 1km 당 0.04점.
 */
export function qualityScore(place: Place, from: LatLng, radiusM: number = BASE_RADIUS_M): number {
  const rating = place.rating ?? 3.8;
  const reviews = Math.log10((place.userRatingCount ?? 0) + 10);
  const km = haversineM(from, place.location) / 1000;
  return rating * reviews - km * 0.4 * (BASE_RADIUS_M / Math.max(radiusM, 100));
}

/** 제외 목록(place_id·이름)을 빼고, 품질 높은 순으로. 같은 이름은 처음 것 하나만. */
export function rankCandidates(
  places: readonly Place[],
  from: LatLng,
  exclude: { placeIds: ReadonlySet<string>; names: ReadonlySet<string> },
  radiusM: number = BASE_RADIUS_M,
): Place[] {
  const seen = new Set<string>();
  // 먼저 정렬하고 그다음 같은 이름을 거른다 — 거꾸로 하면 같은 체인 중 **처음 온(품질 낮을 수 있는)** 지점이 남는다(Codex H).
  return places
    .filter((p) => !exclude.placeIds.has(p.placeId))
    .sort((a, b) => qualityScore(b, from, radiusM) - qualityScore(a, from, radiusM))
    .filter((p) => {
      const k = nameKey(p.name);
      if (k && (exclude.names.has(k) || seen.has(k))) return false;
      if (k) seen.add(k);
      return true;
    });
}

export interface ExcludeSet {
  placeIds: ReadonlySet<string>;
  names: ReadonlySet<string>;
}

/** Day 에 이미 담긴 곳 → 제외 목록. */
export function excludeFrom(stops: readonly Stop[]): ExcludeSet {
  return {
    placeIds: new Set(stops.map((s) => s.place.placeId)),
    names: new Set(stops.map((s) => nameKey(s.place.name)).filter(Boolean)),
  };
}

/**
 * 한 곳 고르기. kind 가 random 이면 후보가 있는 분류 중 하나를 무작위로.
 * rand 는 [0,1) — 테스트에서 고정한다. 고를 게 없으면 null.
 */
export function pickOne(
  candidates: CandidatesByCategory,
  kind: PickKind,
  from: LatLng,
  exclude: ExcludeSet,
  rand: () => number = Math.random,
  radiusM: number = BASE_RADIUS_M,
): { place: Place; category: CourseCategory } | null {
  // 제외(이미 담긴 곳)를 뺀 **뒤에도** 남는 분류만 랜덤 대상 — 안 그러면 빈 분류가 뽑혀 다른 분류가 남았는데도 null(Codex H).
  const rankedBy = (c: CourseCategory) => rankCandidates(candidates[c] ?? [], from, exclude, radiusM);
  const options: { category: CourseCategory; ranked: Place[] }[] = (
    kind === "random" ? (["restaurant", "cafe", "activity"] as const) : [kind]
  )
    .map((category) => ({ category, ranked: rankedBy(category) }))
    .filter((o) => o.ranked.length > 0);
  if (options.length === 0) return null;
  const { category, ranked } = options[Math.floor(rand() * options.length)];
  // 지정한 분류는 1등을, 랜덤은 상위 5곳 중 하나를
  const pool = kind === "random" ? ranked.slice(0, TOP_N) : ranked.slice(0, 1);
  return { place: pool[Math.floor(rand() * pool.length)], category };
}

export interface AutoFillResult {
  /** 채운 순서대로(슬롯 분류 포함) */
  picks: { place: Place; category: CourseCategory }[];
  /** 후보가 모자라 못 채운 슬롯 수 */
  missing: number;
}

/**
 * Day 루트 자동 채우기 — 슬롯마다 "품질 상위 8곳 중 지금 위치에서 가장 가까운 곳"을 이어 붙인다.
 * 품질만 보면 동선이 지그재그가 되고, 거리만 보면 평점 낮은 곳이 끼어서 둘을 섞었다.
 */
export function autoFillDay(
  candidates: CandidatesByCategory,
  start: LatLng,
  exclude: ExcludeSet = { placeIds: new Set(), names: new Set() },
  slots: readonly CourseCategory[] = DEFAULT_SLOTS,
  radiusM: number = BASE_RADIUS_M,
): AutoFillResult {
  const usedIds = new Set(exclude.placeIds);
  const usedNames = new Set(exclude.names);
  const picks: AutoFillResult["picks"] = [];
  let cur = start;
  let missing = 0;

  for (const category of slots) {
    const top = rankCandidates(candidates[category] ?? [], start, { placeIds: usedIds, names: usedNames }, radiusM).slice(0, 8);
    if (top.length === 0) {
      missing += 1;
      continue;
    }
    const next = top.reduce((best, p) =>
      haversineM(cur, p.location) < haversineM(cur, best.location) ? p : best,
    );
    picks.push({ place: next, category });
    usedIds.add(next.placeId);
    const k = nameKey(next.name);
    if (k) usedNames.add(k);
    cur = next.location;
  }
  return { picks, missing };
}

/** 추천으로 고른 장소 → Stop. source 는 recommend. id 는 짧은 임시 id(저장하면 서버가 uuid 로). */
export function stopFromRecommended(input: {
  dayId: string;
  sortKey: number;
  place: Place;
  addedBy: ActorRef | null;
  newId?: () => string;
}): Stop {
  const { dayId, sortKey, place, addedBy, newId = () => crypto.randomUUID() } = input;
  return {
    id: `rec_${newId()}`,
    dayId,
    place: { ...place },
    sortKey,
    status: "candidate",
    source: "recommend",
    moodScore: null,
    note: null,
    addedBy,
    voters: [],
  };
}

/**
 * 장소 키가 없거나 검색이 실패했을 때 쓰는 **샘플 후보**(가짜 장소). 화면에 "샘플"이라고 적는다.
 * 중심 둘레에 분류마다 6곳 — 황금각으로 돌려 겹치지 않게 흩뿌린다. 이름이 가짜라는 게 보이게 짓는다.
 */
export function sampleCandidates(center: LatLng, radiusM: number = BASE_RADIUS_M): CandidatesByCategory {
  // 샘플도 고른 반경 안에 흩뿌린다(2km 기준 250m~1.8km 를 반경에 맞춰 늘이고 줄인다)
  const scale = radiusM / BASE_RADIUS_M;
  const make = (category: CourseCategory, label: string, offset: number): Place[] =>
    Array.from({ length: 6 }, (_, i) => {
      const n = i * 3 + offset;
      const angle = (n * 137.5 * Math.PI) / 180;
      const distM = (250 + n * 90) * scale;
      return {
        // 중심 좌표를 id 에 넣는다 — 다른 동네의 샘플이 같은 id 를 쓰면 저장소(places)에서 위치·이름이 섞인다(Codex H).
        placeId: `sample_${center.lat.toFixed(4)}_${center.lng.toFixed(4)}_${radiusM}_${category}_${i + 1}`,
        category,
        location: {
          lat: center.lat + (distM * Math.cos(angle)) / 111_000,
          lng: center.lng + (distM * Math.sin(angle)) / (111_000 * Math.cos((center.lat * Math.PI) / 180)),
        },
        name: `샘플 ${label} ${i + 1}`,
        rating: Math.round((4.0 + ((n * 7) % 9) / 10) * 10) / 10,
        userRatingCount: 50 + ((n * 37) % 400),
      };
    });
  return {
    restaurant: make("restaurant", "맛집", 0),
    cafe: make("cafe", "카페", 1),
    activity: make("activity", "놀거리", 2),
  };
}
