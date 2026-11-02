import type { Category, Place, ScoredPlace, Stop } from "@/types";

let seq = 0;

/** 테스트용 Place 생성. */
export function makePlace(overrides: Partial<Place> = {}): Place {
  seq += 1;
  return {
    placeId: overrides.placeId ?? `place_${seq}`,
    category: overrides.category ?? "restaurant",
    location: overrides.location ?? { lat: 37.5, lng: 127.0 },
    types: overrides.types,
    primaryType: overrides.primaryType,
    name: overrides.name ?? `장소 ${seq}`,
    rating: overrides.rating,
    userRatingCount: overrides.userRatingCount,
    priceLevel: overrides.priceLevel,
    openingHours: overrides.openingHours,
    googleMapsUri: overrides.googleMapsUri,
  };
}

/** 테스트용 ScoredPlace 생성. */
export function makeScored(
  place: Place,
  score: number,
  distanceM = 0,
  moodScore = 0.5,
): ScoredPlace {
  return { place, score, distanceM, moodScore };
}

export function placeAt(
  category: Category,
  lat: number,
  lng: number,
  placeId?: string,
): Place {
  return makePlace({ category, location: { lat, lng }, placeId });
}

/** 테스트용 Stop 생성(v2 여행 루트). */
export function makeStop(
  id: string,
  sortKey: number,
  overrides: Partial<Stop> = {},
): Stop {
  return {
    id,
    dayId: overrides.dayId ?? "day_1",
    place: overrides.place ?? makePlace({ placeId: `p_${id}` }),
    sortKey,
    status: overrides.status ?? "candidate",
    source: overrides.source ?? "recommend",
    moodScore: overrides.moodScore ?? null,
    note: overrides.note ?? null,
    addedBy: overrides.addedBy ?? { kind: "guest", id: "g1" },
    voteCount: overrides.voteCount ?? 0,
    votedByMe: overrides.votedByMe ?? false,
  };
}
