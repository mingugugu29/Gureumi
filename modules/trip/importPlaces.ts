// [여행루트] 저장한 다른 여행에서 장소 가져오기 — 순수함수(단위 테스트 대상). (2026-11-13)
//
// 오너: "저장된 루트에서 매장을 가져올 수도 있게".
//   지난 여행·다른 여행에 담아 둔 가게를 지금 여행의 Day 에 그대로 담는다.
//
// 지키는 것
//   · 가져오는 건 **장소**뿐이다. 메모·투표·담은 사람은 그 여행의 일이라 따라오지 않는다
//     (투표를 들고 오면 이 여행 일행이 누르지도 않은 표가 생긴다).
//   · 만료돼 이름을 못 보여주는 장소(EXPIRED_PLACE_NAME)는 목록에서 뺀다 — 이름 없는 가게를 고를 수는 없다.
import type { ActorRef, Category, Place, Stop, Trip } from "@/types";
import { EXPIRED_PLACE_NAME } from "./tripRows";

/** 화면에 줄 장소 한 줄. 게스트 ID·메모·투표 같은 그 여행의 사정은 담지 않는다. */
export interface ImportablePlace {
  placeId: string;
  name: string;
  category: Category;
  lat: number;
  lng: number;
  primaryType?: string;
  googleMapsUri?: string;
}

export interface ImportableDay {
  dayIndex: number;
  date: string | null;
  places: ImportablePlace[];
}

/** 여행 → Day 별 가져올 수 있는 장소. 같은 Day 안에서 같은 장소는 한 번만. 빈 Day 는 뺀다. */
export function importableDays(trip: Trip): ImportableDay[] {
  return trip.days
    .map((day) => {
      const seen = new Set<string>();
      const places: ImportablePlace[] = [];
      for (const stop of day.stops) {
        const p = stop.place;
        if (!p.name || p.name === EXPIRED_PLACE_NAME || seen.has(p.placeId)) continue;
        seen.add(p.placeId);
        places.push({
          placeId: p.placeId,
          name: p.name,
          category: p.category,
          lat: p.location.lat,
          lng: p.location.lng,
          ...(p.primaryType ? { primaryType: p.primaryType } : {}),
          ...(p.googleMapsUri ? { googleMapsUri: p.googleMapsUri } : {}),
        });
      }
      return { dayIndex: day.dayIndex, date: day.date, places };
    })
    .filter((d) => d.places.length > 0);
}

/** 가져온 장소 → 지금 여행의 Day 에 담을 Stop. 새로 담는 것과 똑같이 후보·무투표로 시작한다. */
export function stopFromImported(input: {
  dayId: string;
  sortKey: number;
  place: ImportablePlace;
  addedBy: ActorRef | null;
  /** 테스트 주입용. */
  newId?: () => string;
}): Stop {
  const { dayId, sortKey, place, addedBy, newId = () => crypto.randomUUID() } = input;
  const full: Place = {
    placeId: place.placeId,
    category: place.category,
    location: { lat: place.lat, lng: place.lng },
    name: place.name,
    ...(place.primaryType ? { primaryType: place.primaryType } : {}),
    ...(place.googleMapsUri ? { googleMapsUri: place.googleMapsUri } : {}),
  };
  return {
    // placeId 는 300자까지 올 수 있어 이어 붙이면 저장 스키마의 id 200자를 넘는다 → 짧은 임시 id.
    //   저장하면 서버가 새 uuid 로 바꿔 준다(applyIdMap).
    id: `imp_${newId()}`,
    dayId,
    place: full,
    sortKey,
    status: "candidate",
    // 0004 의 source 는 recommend|search 둘뿐이다. 사람이 직접 골라 담은 것이라 search 로 남긴다.
    source: "search",
    moodScore: null,
    note: null,
    addedBy,
    voters: [],
  };
}
