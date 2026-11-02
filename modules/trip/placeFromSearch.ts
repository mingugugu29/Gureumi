// [여행루트] 직접 검색 결과 → 방문지(Stop). (V5-d)
//
// 순수함수 — 단위 테스트 대상. 의존성은 타입과 카테고리 매핑뿐이다.
//
// 왜 모듈로 떼어냈나
//   검색은 **Google 이 주는 말**(types, primaryType, displayName)이고 Stop 은 **우리 말**이다.
//   그 번역을 컴포넌트 안에서 하면, V4 에서 서버 저장이 붙을 때 같은 번역을 서버에도
//   한 번 더 적게 된다. 규칙을 두 군데 적으면 언젠가 한쪽만 고쳐진다(permissions.ts 와 같은 이유).
//
// 💰 비용: 검색 자체는 `attachAutocomplete` 가 Autocomplete → fetchFields 1회로 끝낸다
//   (Essentials 필드만). 체크포인트 §5 "직접검색은 Autocomplete→Details 1회" 그대로다.
//   이 파일은 네트워크를 전혀 건드리지 않는다.
import type { ActorRef, Category, Place, Stop } from "@/types";
import { CATEGORY_GOOGLE_TYPES } from "@/modules/recommendation/category";

/**
 * Google place type → 우리 카테고리 역인덱스.
 *
 * CATEGORY_GOOGLE_TYPES 를 **뒤집어서** 만든다. 손으로 다시 적으면 추천에 쓰는 목록과
 *   갈라져서, "추천에선 카페인데 검색으로 담으면 그 외"가 되는 날이 온다.
 */
const TYPE_TO_CATEGORY: Map<string, Category> = new Map(
  (Object.entries(CATEGORY_GOOGLE_TYPES) as [Category, string[]][]).flatMap(
    ([category, types]) => types.map((t) => [t, category] as [string, Category]),
  ),
);

/**
 * 추천 목록엔 없지만 검색으로는 흔히 나오는 동의어들.
 *
 * 추천 쪽(CATEGORY_GOOGLE_TYPES)에 넣지 않는 이유: 그건 Nearby 에 보내는
 *   `includedTypes` 라서, 넓히면 **추천 결과와 호출 비용**이 같이 바뀐다.
 *   여기는 이미 사용자가 고른 한 곳을 분류만 하는 자리다 — 넓혀도 돈이 안 든다.
 */
const EXTRA_TYPES: Record<string, Category> = {
  bakery: "cafe",
  cafeteria: "cafe",
  tea_house: "cafe",
  bar: "restaurant",
  meal_takeaway: "restaurant",
  food_court: "restaurant",
  korean_restaurant: "restaurant",
  museum: "activity",
  zoo: "activity",
  aquarium: "activity",
  national_park: "activity",
  historical_landmark: "activity",
  hiking_area: "activity",
  observation_deck: "activity",
};

/**
 * Google 이 준 타입들로 우리 카테고리를 고른다. 모르면 `other`.
 *
 * primaryType 을 **먼저** 보는 이유: types 배열에는 `point_of_interest`, `establishment`
 *   같은 포괄 타입이 섞여 있고 순서도 보장되지 않는다. Google 이 "이 장소를 한마디로"
 *   라고 고른 값이 primaryType 이므로 그게 가장 정확하다.
 *
 * 모를 때 `activity` 로 때려넣지 않는 이유: 기차역·숙소·병원이 "놀거리"로 표시된다.
 *   틀린 분류보다 분류를 비워 두는 게 낫다 — 날씨에서 "예보 없으면 지어내지 않는다"와 같은 태도다.
 */
export function categoryFromGoogleTypes(
  types?: string[],
  primaryType?: string,
): Category {
  const lookup = (t: string): Category | undefined =>
    TYPE_TO_CATEGORY.get(t) ?? EXTRA_TYPES[t];

  if (primaryType) {
    const hit = lookup(primaryType);
    if (hit) return hit;
  }
  for (const t of types ?? []) {
    const hit = lookup(t);
    if (hit) return hit;
  }
  return "other";
}

/** 검색 화면이 돌려주는 값 중 이 모듈이 쓰는 부분만. (geocode.ts 의 PlaceSelection 과 호환) */
export interface SearchedPlace {
  location: { lat: number; lng: number };
  formattedAddress: string;
  displayName?: string;
  placeId?: string;
  types?: string[];
  primaryType?: string;
}

/**
 * 표시 이름. displayName 이 없으면 주소라도 보여준다 — 이름 없는 줄은 고를 수가 없다.
 * 주소는 길어서 첫 조각만 쓴다(`전북 전주시 완산구 …` → `전북 전주시 완산구`).
 */
export function searchedPlaceName(sel: SearchedPlace): string {
  if (sel.displayName?.trim()) return sel.displayName.trim();
  const head = sel.formattedAddress.split(",")[0]?.trim();
  return head || "이름 없는 장소";
}

export interface StopFromSearchInput {
  dayId: string;
  sortKey: number;
  selection: SearchedPlace;
  /** 담은 사람. 지금은 목업 게스트, V4 에서 실제 신원이 들어온다. */
  addedBy?: ActorRef | null;
  /**
   * placeId 가 없을 때 쓸 대체 id 생성기(테스트 주입용).
   * Google 이 id 를 안 주는 경우는 드물지만, 없으면 Stop 들끼리 구분이 안 된다.
   */
  fallbackId?: () => string;
}

/**
 * 검색 결과 한 건을 Day 에 담을 Stop 으로 만든다.
 *
 * `source: "search"` 로 남기는 게 중요하다 — 스키마 0004 가 "어떻게 담겼는지(분석용)"로
 *   쓰는 칼럼이고, 화면도 추천으로 담긴 것과 다르게 보여줄 수 있어야 한다.
 * `moodScore: null` 인 이유: 우리가 점수를 매겨 고른 게 아니라 사람이 직접 고른 것이다.
 *   0 을 넣으면 "분위기가 안 맞는 곳"이라는 뜻이 돼 버린다.
 */
export function stopFromSearch({
  dayId,
  sortKey,
  selection,
  addedBy = null,
  fallbackId = () => crypto.randomUUID(),
}: StopFromSearchInput): Stop {
  const placeId = selection.placeId || `search_${fallbackId()}`;
  const place: Place = {
    placeId,
    category: categoryFromGoogleTypes(selection.types, selection.primaryType),
    location: selection.location,
    types: selection.types,
    primaryType: selection.primaryType,
    name: searchedPlaceName(selection),
  };

  return {
    // Stop id 와 place id 를 섞지 않는다 — 같은 장소를 하루에 두 번 들를 수 있다(0004 주석).
    id: `${dayId}_search_${placeId}_${sortKey}`,
    dayId,
    place,
    sortKey,
    status: "candidate",
    source: "search",
    moodScore: null,
    note: null,
    addedBy,
    // 방금 담은 곳이라 아무도 안 눌렀다. 담은 사람이 자동으로 한 표가 되지는 않는다 —
    //   담는 것과 좋아하는 것은 다른 행동이고, 둘을 묶으면 "내가 담았으니 내가 찬성"이
    //   되어 투표 수가 일정의 합의를 못 나타낸다.
    voters: [],
  };
}
