// [여행루트] V3 목업 데이터. (V3)
//
// ⚠️ 임시 데이터다. V4에서 실제 Supabase/Places 연동으로 교체하고 이 파일은 삭제한다.
//   목적: Google API 호출 0회·비용 0원으로 편집기 UI와 상호작용(드래그·Day전환)을 먼저 완성하기.
import type { ActorRef, Day, LatLng, Stop, Trip, TripRole } from "@/types";
import { toVoterKey } from "@/modules/party/identity";
import { SORT_KEY_STEP } from "./sortKey";
import { buildDaySkeleton } from "./schedule";
import { suggestTitle, type TripDraft } from "./draft";

// ──────────────────────────────────────────────────────────────
// 목업 일행 — 담은 사람·투표자·일행 목록이 **같은 사람들**을 가리키게 한다. (V5-c)
// ──────────────────────────────────────────────────────────────
// 왜 한 군데 모아 두나: V5-c 전까지 담은 사람은 `g_me`/`g_friend` 문자열을 이 파일
//   안에서 직접 적고 있었다. 일행 목록(memberStore)과 투표자(voters)가 생기면서
//   같은 사람을 세 파일이 각자 적게 되는데, 하나라도 오타가 나면 "담은 사람이
//   일행 목록에 없는" 상태가 조용히 만들어진다. 그래서 신원은 여기서만 만든다.
//
// ⚠️ 셋 다 게스트다. 주최자는 V4(로그인)에서 `{ kind: "user" }` 가 된다 —
//    지금 user 로 적어 두면 로그인도 없이 사용자 ID 를 가진 사람이 있는 셈이 된다.

export interface MockMemberSeed {
  actor: ActorRef;
  displayName: string;
  role: TripRole;
}

/** 샘플 여행의 일행. 첫 줄이 주최자(= 쿠키가 없을 때의 "나")다. */
export const MOCK_MEMBERS: readonly MockMemberSeed[] = [
  { actor: { kind: "guest", id: "g_me" }, displayName: "지민", role: "owner" },
  { actor: { kind: "guest", id: "g_friend" }, displayName: "민영", role: "editor" },
  { actor: { kind: "guest", id: "g_hyunwoo" }, displayName: "현우", role: "editor" },
  { actor: { kind: "guest", id: "g_sua" }, displayName: "수아", role: "viewer" },
];

/** 쿠키 없이 샘플 여행을 열었을 때의 "나" = 주최자. */
export const MOCK_OWNER: MockMemberSeed = MOCK_MEMBERS[0];

/** 씨앗을 적을 때 쓰는 짧은 이름 — 아래 DAY1/DAY2 가 읽기 쉬워진다. */
const [지민, 민영, 현우] = MOCK_MEMBERS;

interface MockStopSeed {
  name: string;
  lat: number;
  lng: number;
  category: "restaurant" | "cafe" | "activity";
  rating?: number;
  /** 👍 를 누른 사람들. 비면 아무도 안 누른 것. 보기 전용(수아)은 투표할 수 없다. */
  voters?: readonly MockMemberSeed[];
  note?: string;
  /** 담은 사람. 생략하면 주최자/민영이 번갈아 담은 것으로 둔다. */
  addedBy?: ActorRef;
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
    addedBy: seed.addedBy ?? (i % 2 === 0 ? 지민 : 민영).actor,
    voters: (seed.voters ?? []).map((m) => toVoterKey(m.actor)),
  }));
}

// 투표자를 일부러 섞어 둔다 — 화면에서 "나 · 민영", "민영 외 1명", "아무도 안 누름"
//   세 모양이 **한 Day 안에 다** 나오게 해서, 표시가 깨지면 바로 눈에 보이게 한다.
const DAY1: MockStopSeed[] = [
  { name: "전주 한옥마을", lat: 35.8150, lng: 127.1530, category: "activity", rating: 4.4, voters: [민영, 현우] },
  { name: "전동성당", lat: 35.8137, lng: 127.1490, category: "activity", rating: 4.5, voters: [민영] },
  { name: "베테랑 칼국수", lat: 35.8161, lng: 127.1479, category: "restaurant", rating: 4.2, voters: [지민, 민영, 현우], note: "웨이팅 길다던데" },
  { name: "외할머니 솜씨", lat: 35.8175, lng: 127.1512, category: "cafe", rating: 4.3 },
];

const DAY2: MockStopSeed[] = [
  { name: "오목대", lat: 35.8158, lng: 127.1548, category: "activity", rating: 4.3, voters: [현우] },
  { name: "남부시장 청년몰", lat: 35.8117, lng: 127.1440, category: "restaurant", rating: 4.1, addedBy: 현우.actor },
  { name: "전주 향교", lat: 35.8128, lng: 127.1562, category: "activity", rating: 4.4 },
];

/** 전주 1박2일 — 일행 2명이 같이 짜는 중인 여행. */
/**
 * 샘플 여행을 **startDate 부터** 시작하게 날짜만 옮긴다(2026-11-13).
 * 샘플이 지난 날짜면 예보가 없어 구르미 뒤 날씨 무대가 비고, 늘 "다녀왔다" 기분이 된다.
 * 둘러보기 화면에서만 쓴다 — 테스트·다른 곳의 mockTrip() 날짜는 그대로다.
 */
export function mockTripStartingOn(startDate: string): Trip {
  const trip = mockTrip();
  const [y, m, d] = startDate.split("-").map(Number);
  const iso = (offset: number) => new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
  return {
    ...trip,
    startDate: iso(0),
    endDate: iso(trip.days.length - 1),
    days: trip.days.map((day, i) => ({ ...day, date: iso(i) })),
  };
}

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
  /** 담는 사람. 생략하면 주최자 — 일행 목록에 없는 사람이 담은 것으로 보이면 안 된다. */
  addedBy: ActorRef = MOCK_OWNER.actor,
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
      addedBy,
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
