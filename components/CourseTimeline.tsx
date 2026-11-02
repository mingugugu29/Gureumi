"use client";

// 맛집→카페→놀거리 코스 타임라인(번호 스텝퍼). (Step 5, AC-6/AC-7/AC-9)
import type { Category, Course } from "@/types";
import { COURSE_CATEGORY_ORDER } from "@/modules/recommendation/category";
import { CATEGORY_MARKER } from "@/modules/map/markers";
import { estimateWalkMinutes } from "@/modules/course/route";
import PlaceCard from "./PlaceCard";
import ShareButton from "./ShareButton";

export interface CourseTimelineProps {
  course: Course;
  emptyCategories: Category[];
  highlightedPlaceId?: string | null;
  /** 재추천 후보가 소진된 슬롯들(안내 표시용). */
  exhaustedSlots?: Set<number>;
  readOnly?: boolean;
  onHover?: (placeId: string | null) => void;
  onSwap?: (slotOrder: 0 | 1 | 2) => void;
}

export default function CourseTimeline({
  course,
  emptyCategories,
  highlightedPlaceId,
  exhaustedSlots,
  readOnly,
  onHover,
  onSwap,
}: CourseTimelineProps) {
  const totalKm =
    course.totalDistM !== null ? (course.totalDistM / 1000).toFixed(1) : null;
  const walkMin =
    course.totalDistM !== null ? estimateWalkMinutes(course.totalDistM) : null;
  const courseId = course.id || undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {totalKm !== null ? (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-paper-soft px-3 py-1 text-xs text-muted">
            <span aria-hidden>🚶</span>
            <span>
              총 <strong className="font-semibold text-ink">{totalKm}km</strong>
              {" · 도보 약 "}
              <strong className="font-semibold text-ink">{walkMin}분</strong>
            </span>
          </p>
        ) : (
          <span />
        )}
        {!readOnly && course.slots.length > 0 && <ShareButton course={course} />}
      </div>

      <ol className="flex flex-col">
        {COURSE_CATEGORY_ORDER.map((category, idx) => {
          const slot = course.slots.find((s) => s.category === category);
          const meta = CATEGORY_MARKER[category];
          const isLast = idx === COURSE_CATEGORY_ORDER.length - 1;
          const isEmpty = !slot && emptyCategories.includes(category);
          if (!slot && !isEmpty) return null;

          return (
            <li key={category} className="flex gap-3.5">
              {/* 스텝 레일: 번호 원 + 연결선 */}
              <div className="flex flex-col items-center pt-1">
                <span
                  className={
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold " +
                    (isEmpty
                      ? "bg-paper-soft text-muted-soft ring-1 ring-line"
                      : "bg-brand-500 text-white shadow-soft")
                  }
                >
                  {meta.order}
                </span>
                {!isLast && (
                  <span
                    className="mt-1 w-px grow bg-line"
                    aria-hidden
                  />
                )}
              </div>

              {/* 콘텐츠 */}
              <div className={isLast ? "min-w-0 flex-1" : "min-w-0 flex-1 pb-3"}>
                {slot ? (
                  <PlaceCard
                    slot={slot}
                    courseId={courseId}
                    readOnly={readOnly}
                    highlighted={slot.place.placeId === highlightedPlaceId}
                    exhausted={exhaustedSlots?.has(slot.slotOrder)}
                    onHover={onHover}
                    onSwap={onSwap}
                  />
                ) : (
                  <div className="rounded-2xl border border-dashed border-line bg-paper-soft/60 px-4 py-5 text-center text-sm text-muted">
                    이 반경에 {meta.emoji} {meta.labelKo}이(가) 없어요
                    <br />
                    <span className="text-xs text-muted-soft">
                      반경을 넓혀보세요
                    </span>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
