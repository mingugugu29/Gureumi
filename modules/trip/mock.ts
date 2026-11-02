// [여행루트] V3 목업 데이터. (V3)
//
// ⚠️ 임시 데이터다. V4에서 실제 Supabase/Places 연동으로 교체하고 이 파일은 삭제한다.
//   목적: Google API 호출 0회·비용 0원으로 편집기 UI와 상호작용(드래그·Day전환)을 먼저 완성하기.
import type { Day, LatLng, Stop, Trip } from "@/types";
import { SORT_KEY_STEP } from "./sortKey";
import { buildDaySkeleton } from "./schedule";
import { suggestTitle, type TripDraft } from "./draft";

interface MockStopSeed {
  name: string;
  lat: number;
  lng: number;
  category: "restaurant" | "cafe" | "activity";
  rating?: number;
  voteCount?: number;
  note?: string;
}

function buildStops(dayId: string, seeds: MockStopSeed[]): Stop[] {
  return seeds.map((seed, i) => ({
    id: `${dayId}_stop_${i + 1}`,
    dayId,
    place: {
      placeId: `mock_${dayId}_${i + 1}`,
      category: seed.category,
      location: { lat: seed.lat, lng: seed.lng },
      name: seed.name,
      rating: seed.rating,
    },
    sortKey: (i + 1) * SORT_KEY_STEP,
    status: "candidate",
    source: "recommend",
    moodScore: null,
    note: seed.note ?? null,
    addedBy: { kind: "guest", id: i % 2 === 0 ? "g_me" : "g_friend" },
    voteCount: seed.voteCount ?? 0,
    votedByMe: false,
  }));
}

const DAY1: MockStopSeed[] = [
  { name: "전주 한옥마을", lat: 35.8150, lng: 127.1530, category: "activity", rating: 4.4, voteCount: 2 },
  { name: "전동성당", lat: 35.8137, lng: 127.1490, category: "activity", rating: 4.5, voteCount: 1 },
  { name: "베테랑 칼국수", lat: 35.8161, lng: 127.1479, category: "restaurant", rating: 4.2, voteCount: 3, note: "웨이팅 길다던데" },
  { name: "외할머니 솜씨", lat: 35.8175, lng: 127.1512, category: "cafe", rating: 4.3 },
];

const DAY2: MockStopSeed[] = [
  { name: "오목대", lat: 35.8158, lng: 127.1548, category: "activity", rating: 4.3, voteCount: 1 },
  { name: "남부시장 청년몰", lat: 35.8117, lng: 127.1440, category: "restaurant", rating: 4.1 },
  { name: "전주 향교", lat: 35.8128, lng: 127.1562, category: "activity", rating: 4.4 },
];

/** 전주 1박2일 — 일행 2명이 같이 짜는 중인 여행. */
export function mockTrip(): Trip {
  const days: Day[] = [
    {
      id: "day_1",
      tripId: "trip_demo",
      dayIndex: 1,
      date: "2026-11-07",
      memo: "한옥마을 중심으로 걷기",
      stops: buildStops("day_1", DAY1),
      totalDistM: null,
    },
    {
      id: "day_2",
      tripId: "trip_demo",
      dayIndex: 2,
      date: "2026-11-08",
      memo: null,
      stops: buildStops("day_2", DAY2),
      totalDistM: null,
    },
  ];

  return {
    id: "trip_demo",
    title: "전주 1박2일",
    base: { lat: 35.8160, lng: 127.1510 }, // 숙소(한옥마을 인근)
    startDate: "2026-11-07",
    endDate: "2026-11-08",
    moodIds: ["aesthetic", "quiet"],
    defaultRadiusM: 1500,
    days,
    createdAt: "2026-10-29T00:00:00.000Z",
  };
}

/**
 * 목업 "장소 더 담기"용 후보 — V4에서 실제 추천·검색 결과로 대체.
 * 기준 위치 주변에 흩어진 가짜 장소를 만든다. 여행지를 바꿔도 엉뚱한 곳이 담기지 않게
 * 고정 좌표가 아니라 base 기준 오프셋으로 계산한다.
 */
export function mockCandidates(
  dayId: string,
  existingCount: number,
  base: LatLng,
): Stop[] {
  const categories = ["restaurant", "cafe", "activity"] as const;
  const names = ["주변 맛집", "주변 카페", "주변 놀거리"];
  const idx = existingCount % 3;

  // 황금각(137.5°)으로 돌려가며 뿌리면 겹치지 않고 고르게 퍼진다
  const angle = (existingCount * 137.5 * Math.PI) / 180;
  const distM = 300 + existingCount * 120;
  const dLat = (distM * Math.cos(angle)) / 111_000;
  const dLng =
    (distM * Math.sin(angle)) /
    (111_000 * Math.cos((base.lat * Math.PI) / 180));

  return buildStops(`${dayId}_extra_${existingCount}`, [
    {
      name: `${names[idx]} ${existingCount + 1}`,
      lat: base.lat + dLat,
      lng: base.lng + dLng,
      category: categories[idx],
      rating: 4.0 + (existingCount % 5) / 10,
    },
  ]);
}

/**
 * 표지(여행 만들기)에서 받은 값으로 빈 여행을 만든다.
 * Day는 날짜 범위로 자동 생성되고, 방문지는 비어 있다.
 */
export function tripFromDraft(draft: TripDraft): Trip {
  const base = draft.base as LatLng; // canCreate 통과분만 들어온다
  const skeleton = buildDaySkeleton(draft.startDate, draft.endDate);
  const title =
    draft.title.trim() ||
    suggestTitle(draft.placeName, draft.startDate, draft.endDate) ||
    "새 여행";

  return {
    id: "trip_draft",
    title,
    base,
    startDate: draft.startDate,
    endDate: draft.endDate,
    moodIds: draft.moodIds,
    defaultRadiusM: 1500,
    days: skeleton.map((d) => ({
      id: `day_${d.dayIndex}`,
      tripId: "trip_draft",
      dayIndex: d.dayIndex,
      date: d.date,
      memo: null,
      stops: [],
      totalDistM: null,
    })),
    createdAt: new Date().toISOString(),
  };
}
