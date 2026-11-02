"use client";

// [임시] UI/UX 시안 미리보기 — 더미 데이터로 코스 결과 화면을 렌더한다.
// 실데이터/키 없이 컴포넌트 디자인을 확인하기 위한 용도. (검토 후 삭제 가능)
import { useState } from "react";
import CourseTimeline from "@/components/CourseTimeline";
import type { Course } from "@/types";

const DEMO_COURSE: Course = {
  id: "demo",
  anchor: { lat: 37.5447, lng: 127.0557 },
  radiusM: 2000,
  moodIds: ["aesthetic", "nightview"],
  totalDistM: 1850,
  shareSlug: "demo",
  createdAt: new Date().toISOString(),
  savedAt: null,
  slots: [
    {
      slotOrder: 0,
      category: "restaurant",
      moodScore: 0.82,
      swapCount: 0,
      place: {
        placeId: "p1",
        category: "restaurant",
        location: { lat: 37.5449, lng: 127.056 },
        name: "성수동 감성 비스트로",
        rating: 4.5,
        userRatingCount: 1280,
        priceLevel: 2,
        openingHours: ["월–일 11:30 ~ 22:00"],
        googleMapsUri: "https://maps.google.com",
      },
    },
    {
      slotOrder: 1,
      category: "cafe",
      moodScore: 0.55,
      swapCount: 1,
      place: {
        placeId: "p2",
        category: "cafe",
        location: { lat: 37.5455, lng: 127.0542 },
        name: "연무장길 로스터스",
        rating: 4.3,
        userRatingCount: 642,
        priceLevel: 2,
        openingHours: ["월–일 10:00 ~ 23:00"],
        googleMapsUri: "https://maps.google.com",
      },
    },
    {
      slotOrder: 2,
      category: "activity",
      moodScore: 0.28,
      swapCount: 0,
      place: {
        placeId: "p3",
        category: "activity",
        location: { lat: 37.5443, lng: 127.0374 },
        name: "서울숲 산책로",
        rating: 4.6,
        userRatingCount: 5400,
        priceLevel: 0,
        openingHours: ["연중무휴 · 야간개방"],
        googleMapsUri: "https://maps.google.com",
      },
    },
  ],
};

export default function PreviewPage() {
  const [highlighted, setHighlighted] = useState<string | null>(null);

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-4 md:p-8">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-paper-soft px-3 py-1 text-xs font-semibold tracking-tightish text-muted">
          UI/UX 시안 미리보기 (더미 데이터)
        </span>
        <h1 className="text-[28px] font-bold leading-tight tracking-tightish text-ink md:text-[34px]">
          오늘의 코스, 한 번에 완성해 드려요
        </h1>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          숙소 위치와 무드를 고르면 동선을 고려한 맛집 → 카페 → 놀거리 3곳 코스를 만들어 드려요.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-[360px_1fr]">
        {/* 좌측: 코스 결과 카드 */}
        <section className="flex flex-col gap-4">
          <div className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-xs font-medium text-brand-700">
            🌸 감성있는 · 🌃 야경좋은 무드로 추천된 코스
          </div>
          <CourseTimeline
            course={DEMO_COURSE}
            emptyCategories={[]}
            highlightedPlaceId={highlighted}
            onHover={setHighlighted}
            onSwap={() => {}}
          />
        </section>

        {/* 우측: 지도 자리(키 없을 때 폴백 모습) */}
        <section className="flex min-h-[420px] items-center justify-center rounded-2xl border border-line bg-paper-soft text-center md:sticky md:top-8 md:h-[calc(100vh-4rem)]">
          <div className="px-6 text-sm text-muted-soft">
            🗺️ 지도 영역
            <br />
            (실제로는 숙소 핀 + 코스 3곳 핀이 표시됩니다)
          </div>
        </section>
      </div>
    </main>
  );
}
