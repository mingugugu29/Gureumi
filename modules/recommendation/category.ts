// [추천엔진] 우리 카테고리(맛집/카페/놀거리) ↔ Google Places types 매핑. (Step 3)
import type { CourseCategory } from "@/types";

/**
 * 카테고리별 Nearby Search에 사용할 Google place types.
 * FieldMask와 함께 includedTypes로 전달.
 */
// `other` 가 여기 없는 건 의도다 — 그건 "우리가 찾아 주는 분류"가 아니라
// "사용자가 직접 검색해 담았는데 우리 3분류에 안 맞는 것"이다. Nearby 로 찾지 않는다.
export const CATEGORY_GOOGLE_TYPES: Record<CourseCategory, string[]> = {
  restaurant: ["restaurant"],
  cafe: ["cafe", "coffee_shop"],
  activity: ["tourist_attraction", "park", "art_gallery", "amusement_park"],
};

/** 코스 슬롯 고정 순서. */
export const COURSE_CATEGORY_ORDER: CourseCategory[] = [
  "restaurant",
  "cafe",
  "activity",
];
