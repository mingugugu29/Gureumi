// [여행루트] "추천 채우기" 후보 목록. (V2)
// 순수함수 — 단위 테스트 대상.
//
// v1 composeCourse()의 책임 축소판:
//   v1은 맛집→카페→놀거리 3곳을 **우리가 골라서** 완성된 코스를 돌려줬다.
//   v2는 고르는 주체가 사용자이므로, 카테고리별 후보를 **여러 개 보여주기만** 한다.
//   (기획서 §6-2 "compose 책임축소 — 선정은 사용자가")
import type { CourseCategory, ScoredPlace } from "@/types";
import { COURSE_CATEGORY_ORDER } from "@/modules/recommendation/category";

/** 카테고리당 기본으로 보여줄 후보 수. 바텀시트 한 화면에 적당한 양. */
export const DEFAULT_CANDIDATE_LIMIT = 6;

export interface CandidateInput {
  /** 카테고리별 랭킹 내림차순 후보(추천엔진 결과). */
  rankedByCategory: Record<CourseCategory, ScoredPlace[]>;
  /** 이미 Day에 담긴 place_id — 후보에서 뺀다. */
  excludePlaceIds?: Iterable<string>;
  limitPerCategory?: number;
}

export interface CandidateResult {
  byCategory: Record<CourseCategory, ScoredPlace[]>;
  /** 보여줄 후보가 하나도 없는 카테고리(빈 상태 안내용). */
  emptyCategories: CourseCategory[];
}

/**
 * 카테고리별 상위 N개 후보를 추린다.
 * 이미 담긴 장소는 제외하고, 같은 장소가 두 카테고리에 겹쳐 나오면 먼저 나온 쪽에만 남긴다.
 */
export function pickCandidates(input: CandidateInput): CandidateResult {
  const limit = input.limitPerCategory ?? DEFAULT_CANDIDATE_LIMIT;
  const used = new Set(input.excludePlaceIds ?? []);

  const byCategory = {} as Record<CourseCategory, ScoredPlace[]>;
  const emptyCategories: CourseCategory[] = [];

  for (const category of COURSE_CATEGORY_ORDER) {
    const picked: ScoredPlace[] = [];
    for (const candidate of input.rankedByCategory[category] ?? []) {
      if (picked.length >= limit) break;
      if (used.has(candidate.place.placeId)) continue;
      used.add(candidate.place.placeId);
      picked.push(candidate);
    }
    byCategory[category] = picked;
    if (picked.length === 0) emptyCategories.push(category);
  }

  return { byCategory, emptyCategories };
}
