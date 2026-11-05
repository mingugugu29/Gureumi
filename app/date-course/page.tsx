"use client";

// [v1] 데이트 코스 추천 — 숙소입력 + 무드선택 + 반경 + 추천 → 결과(지도+코스). (Step 2/4/5 통합)
//
// 📍 2026-11-02 에 `/` 에서 **여기(`/date-course`)로 옮겼다.** (오너 지시 "뒤집어")
//   앱의 첫 화면은 이제 여행 루트 플래너다. 이 화면은 아직 쓸 수 있는 v1 기능이라
//   지우지 않고 자기 주소를 줬다 — 덤으로 V4 때 **이 폴더만 지우면** 정리가 끝난다
//   (체크포인트 §4 "V4 끝나면 v1 코스 경로 제거").
import { useCallback, useState } from "react";
import AddressSearch from "@/components/AddressSearch";
import AppHeader from "@/components/shell/AppHeader";
import PageShell from "@/components/shell/PageShell";
import RadiusSlider from "@/components/RadiusSlider";
import MoodChips from "@/components/MoodChips";
import CourseTimeline from "@/components/CourseTimeline";
import MapView from "@/modules/map/MapView";
import { DEFAULT_RADIUS_M } from "@/modules/location/radius";
import { COURSE_CATEGORY_ORDER } from "@/modules/recommendation/category";
import { swapSlot } from "@/modules/course/swap";
import type { PlaceSelection } from "@/modules/location/geocode";
import type { LatLng, MoodId, Place, RecommendResult } from "@/types";

export default function HomePage() {
  const [anchor, setAnchor] = useState<LatLng | null>(null);
  const [address, setAddress] = useState<string>("");
  const [radiusM, setRadiusM] = useState<number>(DEFAULT_RADIUS_M);
  const [moods, setMoods] = useState<MoodId[]>([]);

  const [result, setResult] = useState<RecommendResult | null>(null);
  const [highlightedPlaceId, setHighlightedPlaceId] = useState<string | null>(
    null,
  );
  // 슬롯별 "재추천 후보 소진" 표시(풀에 더 보여줄 장소가 없을 때).
  const [exhaustedSlots, setExhaustedSlots] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = useCallback((sel: PlaceSelection) => {
    setAnchor(sel.location);
    setAddress(sel.formattedAddress);
  }, []);

  const handleAnchorChange = useCallback((loc: LatLng) => {
    setAnchor(loc);
    setAddress("");
  }, []);

  const canRecommend = anchor !== null && moods.length > 0; // AC-4

  const recommend = useCallback(async () => {
    if (!anchor) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/course/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ center: anchor, radiusM, moodIds: moods }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "추천 생성에 실패했습니다.");
      setResult(data as RecommendResult);
      setExhaustedSlots(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : "알 수 없는 오류");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [anchor, radiusM, moods]);

  // 클라이언트 swap: 후보 풀 재사용(추가 API 호출 0)
  const handleSwap = useCallback(
    (slotOrder: 0 | 1 | 2) => {
      if (!result) return;
      const category = COURSE_CATEGORY_ORDER[slotOrder];
      const pool = result.candidatesByCategory[category] ?? [];
      const idOf = (c: typeof result.course) =>
        c.slots.find((s) => s.slotOrder === slotOrder)?.place.placeId;

      const before = idOf(result.course);
      const nextCourse = swapSlot(result.course, slotOrder, pool);
      const changed = idOf(nextCourse) !== before;

      // 풀 소진(교체 후보 없음) → 해당 슬롯에 안내 표시. 교체 성공 시 해제.
      setExhaustedSlots((prev) => {
        const next = new Set(prev);
        if (changed) next.delete(slotOrder);
        else next.add(slotOrder);
        return next;
      });

      if (!changed) return; // 변화 없으면 결과/이벤트 갱신 불필요

      setResult({ ...result, course: nextCourse });
      // KPI② 신호: 재추천 발생(fire-and-forget)
      fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "slot_swapped", props: { slotOrder } }),
      }).catch(() => {});
    },
    [result],
  );

  const coursePlaces: Place[] = result?.course.slots.map((s) => s.place) ?? [];

  return (
    // 홈에서 들어오는 화면이 됐으니 **나갈 길**이 화면에 있어야 한다 —
    //   폰에서 뒤로가기가 없으면 앱을 끄는 수밖에 없다(표지와 같은 이유).
    <PageShell header={<AppHeader title="데이트 코스 추천" back={{ href: "/", label: "홈으로" }} />}>
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-7 p-4 md:p-8">

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold tracking-tightish text-brand-600">
          <span aria-hidden>✨</span> 무드로 그리는 데이트 동선
        </span>
        <h1 className="text-[28px] font-bold leading-tight tracking-tightish text-ink md:text-[34px]">
          오늘의 코스,
          <br className="md:hidden" /> 한 번에 완성해 드려요
        </h1>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          숙소 위치와 무드를 고르면 동선을 고려한{" "}
          <span className="font-medium text-ink-soft">
            맛집 → 카페 → 놀거리
          </span>{" "}
          3곳 코스를 자동으로 만들어 드려요.
        </p>
      </header>

      {/* grid 칸에는 `min-w-0` 이 필요하다. 없으면 칸의 최소폭이 **내용의 최소폭**이 돼서
          (여기서는 주소검색 입력·지도) 폰에서 칸이 화면보다 넓어지고, 페이지 전체가
          가로로 밀린다 — 7px 쯤이라 눈에는 잘 안 띄고 손가락에만 걸린다. */}
      <div className="grid gap-6 md:grid-cols-[340px_1fr]">
        {/* 좌측: 입력 + 결과 */}
        <section className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 shadow-soft">
            <AddressSearch onSelect={handleSelect} />
            <RadiusSlider valueM={radiusM} onChange={setRadiusM} />

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium tracking-tightish text-muted">
                무드
              </span>
              <MoodChips selected={moods} onChange={setMoods} />
            </div>

            <button
              type="button"
              disabled={!canRecommend || loading}
              onClick={recommend}
              className="rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-paper shadow-soft transition-all hover:bg-brand-600 hover:shadow-lift disabled:cursor-not-allowed disabled:bg-muted-soft disabled:shadow-none"
              title={canRecommend ? "" : "숙소 위치와 무드를 먼저 선택하세요"}
            >
              {loading ? "코스 만드는 중…" : "코스 추천받기"}
            </button>

            {anchor && (
              <p className="text-xs leading-relaxed text-muted">
                📍 {address || "지도에서 지정한 위치"}
                <br />
                <span className="tabular-nums text-muted-soft">
                  ({anchor.lat.toFixed(5)}, {anchor.lng.toFixed(5)})
                </span>
              </p>
            )}

            {error && (
              <p className="rounded-xl bg-amber-50 dark:bg-amber-400/15 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                {error}
              </p>
            )}
          </div>

          {result && (
            <CourseTimeline
              course={result.course}
              emptyCategories={result.emptyCategories}
              highlightedPlaceId={highlightedPlaceId}
              exhaustedSlots={exhaustedSlots}
              onHover={setHighlightedPlaceId}
              onSwap={handleSwap}
            />
          )}
        </section>

        {/* 우측: 지도 */}
        <section className="min-w-0 min-h-[360px] md:sticky md:top-8 md:h-[calc(100vh-4rem)]">
          <MapView
            anchor={anchor}
            radiusM={radiusM}
            places={coursePlaces}
            highlightedPlaceId={highlightedPlaceId}
            onAnchorChange={handleAnchorChange}
            onMarkerClick={setHighlightedPlaceId}
          />
        </section>
      </div>
    </main>
    </PageShell>
  );
}
