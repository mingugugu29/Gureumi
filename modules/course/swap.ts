// [코스구성] 슬롯별 재추천 (중복 제외). (Step 5)
// 순수함수 — 단위 테스트 대상. 후보 풀에서 다음 후보로 교체(이미 코스에 포함된 place 제외).
// 풀 우선 사용으로 추가 API 호출 0 목표(§8).
import type { Course, LatLng, ScoredPlace } from "@/types";
import { haversineM } from "./route";

function recomputeTotalDist(anchor: LatLng, course: Course): number {
  let total = 0;
  let prev = anchor;
  for (const slot of course.slots) {
    total += haversineM(prev, slot.place.location);
    prev = slot.place.location;
  }
  return Math.round(total);
}

/**
 * 지정 슬롯을 같은 카테고리 후보 풀의 다음 장소로 교체.
 * 현재 코스에 포함된 place_id(교체 대상 제외)는 건너뛴다. 교체할 후보가 없으면 원본 반환.
 */
export function swapSlot(
  course: Course,
  slotOrder: 0 | 1 | 2,
  candidatePool: ScoredPlace[],
): Course {
  const targetIdx = course.slots.findIndex((s) => s.slotOrder === slotOrder);
  if (targetIdx === -1) return course;

  const target = course.slots[targetIdx];
  // 교체 대상 외 현재 코스에 쓰인 place_id
  const usedElsewhere = new Set(
    course.slots
      .filter((_, i) => i !== targetIdx)
      .map((s) => s.place.placeId),
  );
  const currentId = target.place.placeId;

  // 풀은 점수 내림차순 가정. 현재 장소 다음 순위의 미사용 후보 선택.
  const currentRank = candidatePool.findIndex(
    (c) => c.place.placeId === currentId,
  );
  const ordered =
    currentRank >= 0
      ? [
          ...candidatePool.slice(currentRank + 1),
          ...candidatePool.slice(0, currentRank),
        ]
      : candidatePool;

  const next = ordered.find(
    (c) => c.place.placeId !== currentId && !usedElsewhere.has(c.place.placeId),
  );
  if (!next) return course;

  const newSlots = course.slots.map((s, i) =>
    i === targetIdx
      ? {
          ...s,
          place: next.place,
          moodScore: next.moodScore,
          swapCount: s.swapCount + 1,
        }
      : s,
  );

  const updated: Course = { ...course, slots: newSlots };
  updated.totalDistM = recomputeTotalDist(course.anchor, updated);
  return updated;
}
