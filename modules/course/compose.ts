// [코스구성] 3슬롯 선정 (맛집→카페→놀거리, 동선 고려). (Step 5)
// 순수함수 — 단위 테스트 대상. 맛집을 앵커로 잡고 카페·놀거리는 누적 이동거리 최소 조합을
// 그리디 선택(3곳이라 조합 폭발 없음). 이미 코스에 포함된 place_id 는 중복 제외.
import type {
  Category,
  CourseCategory,
  Course,
  CourseSlot,
  LatLng,
  MoodId,
  ScoredPlace,
} from "@/types";
import { COURSE_CATEGORY_ORDER } from "@/modules/recommendation/category";
import { haversineM } from "./route";
import { proximity } from "@/modules/recommendation/ranking";

export interface ComposeInput {
  anchor: LatLng;
  radiusM: number;
  moodIds: MoodId[];
  /** 카테고리별 랭킹 내림차순 후보. */
  rankedByCategory: Record<CourseCategory, ScoredPlace[]>;
}

export interface ComposeResult {
  course: Course;
  /** 반경 내 후보가 0건인 카테고리(AC-9 빈 상태). */
  emptyCategories: CourseCategory[];
}

/** 후보 중 from 지점과의 근접도를 가미해 최적 1곳 선택(used 제외). */
function pickNearest(
  candidates: ScoredPlace[],
  from: LatLng,
  used: Set<string>,
): ScoredPlace | null {
  let best: ScoredPlace | null = null;
  let bestValue = -Infinity;
  for (const c of candidates) {
    if (used.has(c.place.placeId)) continue;
    // 종합점수 × 직전 지점과의 근접도 → 동선 짧은 조합 선호
    const value = c.score * proximity(haversineM(from, c.place.location));
    if (value > bestValue) {
      bestValue = value;
      best = c;
    }
  }
  return best;
}

function toSlot(order: 0 | 1 | 2, category: Category, c: ScoredPlace): CourseSlot {
  return {
    slotOrder: order,
    category,
    place: c.place,
    moodScore: c.moodScore,
    swapCount: 0,
  };
}

/** 맛집→카페→놀거리 순서 고정. 동선 고려해 3곳 선정. */
export function composeCourse(input: ComposeInput): ComposeResult {
  const { anchor, radiusM, moodIds, rankedByCategory } = input;
  const used = new Set<string>();
  const slots: CourseSlot[] = [];
  const emptyCategories: CourseCategory[] = [];

  // 직전 지점(처음엔 숙소) 기준으로 순서대로 가까운 후보 선택
  let from: LatLng = anchor;
  COURSE_CATEGORY_ORDER.forEach((category, idx) => {
    const candidates = rankedByCategory[category] ?? [];
    const picked = pickNearest(candidates, from, used);
    if (!picked) {
      emptyCategories.push(category);
      return;
    }
    used.add(picked.place.placeId);
    slots.push(toSlot(idx as 0 | 1 | 2, category, picked));
    from = picked.place.location;
  });

  // 동선 총거리: 숙소 → 슬롯 순서대로
  let totalDistM = 0;
  let prev: LatLng = anchor;
  for (const slot of slots) {
    totalDistM += haversineM(prev, slot.place.location);
    prev = slot.place.location;
  }

  const course: Course = {
    id: "",
    anchor,
    radiusM,
    moodIds,
    slots,
    totalDistM: slots.length > 0 ? Math.round(totalDistM) : null,
    shareSlug: null,
    createdAt: "",
    savedAt: null,
  };

  return { course, emptyCategories };
}
