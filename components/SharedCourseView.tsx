"use client";

// 공유/저장된 코스 읽기전용 뷰(지도 + 타임라인 + 하이라이트). (Step 6, AC-12)
import { useState } from "react";
import MapView from "@/modules/map/MapView";
import CourseTimeline from "@/components/CourseTimeline";
import type { Category, Course, Place } from "@/types";

export interface SharedCourseViewProps {
  course: Course;
  emptyCategories: Category[];
}

export default function SharedCourseView({
  course,
  emptyCategories,
}: SharedCourseViewProps) {
  const [highlightedPlaceId, setHighlightedPlaceId] = useState<string | null>(
    null,
  );
  const places: Place[] = course.slots.map((s) => s.place);

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_360px]">
      <CourseTimeline
        course={course}
        emptyCategories={emptyCategories}
        readOnly
        highlightedPlaceId={highlightedPlaceId}
        onHover={setHighlightedPlaceId}
      />
      <section className="min-h-[360px] md:sticky md:top-8 md:h-[calc(100vh-4rem)]">
        <MapView
          anchor={course.anchor}
          radiusM={course.radiusM}
          places={places}
          highlightedPlaceId={highlightedPlaceId}
          interactive={false}
          onMarkerClick={setHighlightedPlaceId}
        />
      </section>
    </div>
  );
}
