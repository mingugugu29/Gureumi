// 공유/저장 코스 복원 페이지. (Step 6, AC-12)
// share_slug(또는 id)로 코스 + 슬롯을 로드하고, 표시용 상세는 캐시 경유로 채운다.
import { notFound } from "next/navigation";
import { serverClient } from "@/lib/supabase";
import { getCachedDetails, setCachedDetails } from "@/lib/placesCache";
import { fetchPlaceDetails } from "@/modules/recommendation/details";
import SharedCourseView from "@/components/SharedCourseView";
import type { Category, Course, CourseSlot, Place } from "@/types";
import { placesApiKey } from "@/modules/settings/keyStore";

export const dynamic = "force-dynamic";

interface CourseRow {
  id: string;
  anchor_lat: number;
  anchor_lng: number;
  radius_m: number;
  mood_ids: string[];
  total_dist_m: number | null;
  share_slug: string | null;
  created_at: string;
  saved_at: string | null;
}

interface SlotRow {
  slot_order: number;
  category: Category;
  place_id: string;
  mood_score: number | null;
  swap_count: number;
}

async function buildSlotPlace(row: SlotRow): Promise<Place> {
  let payload = await getCachedDetails(row.place_id).catch(() => null);
  if (!payload) {
    try {
      const apiKey = placesApiKey();
      payload = await fetchPlaceDetails(row.place_id, { apiKey });
      await setCachedDetails(row.place_id, payload).catch(() => {});
    } catch {
      payload = null;
    }
  }
  return {
    placeId: row.place_id,
    category: row.category,
    location: payload?.location ?? { lat: 0, lng: 0 },
    name: payload?.name,
    rating: payload?.rating,
    userRatingCount: payload?.userRatingCount,
    priceLevel: payload?.priceLevel,
    photoName: payload?.photoName,
    openingHours: payload?.openingHours,
    googleMapsUri: payload?.googleMapsUri,
  };
}

async function loadCourse(
  slug: string,
): Promise<{ course: Course; emptyCategories: Category[] } | null> {
  const sb = serverClient();

  // 보안: 공유는 share_slug 로만 조회한다(Critical).
  // id(UUID) fallback 을 두면 공유 의도가 없는(slug 없는) 비공개 코스가
  // UUID 추측/유출만으로 노출되므로 제거. slug 없는 코스는 접근 불가.
  const { data } = await sb
    .from("courses")
    .select("*")
    .eq("share_slug", slug)
    .maybeSingle();
  const courseRow = data as CourseRow | null;
  if (!courseRow) return null;

  const { data: slotData } = await sb
    .from("course_slots")
    .select("slot_order, category, place_id, mood_score, swap_count")
    .eq("course_id", courseRow.id)
    .order("slot_order");

  const slotRows = (slotData ?? []) as SlotRow[];

  const slots: CourseSlot[] = await Promise.all(
    slotRows.map(async (row) => ({
      slotOrder: row.slot_order as 0 | 1 | 2,
      category: row.category,
      place: await buildSlotPlace(row),
      moodScore: row.mood_score,
      swapCount: row.swap_count,
    })),
  );

  const course: Course = {
    id: courseRow.id,
    anchor: { lat: courseRow.anchor_lat, lng: courseRow.anchor_lng },
    radiusM: courseRow.radius_m,
    moodIds: courseRow.mood_ids as Course["moodIds"],
    slots,
    totalDistM: courseRow.total_dist_m,
    shareSlug: courseRow.share_slug,
    createdAt: courseRow.created_at,
    savedAt: courseRow.saved_at,
  };

  return { course, emptyCategories: [] };
}

export default async function SharedCoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let result: { course: Course; emptyCategories: Category[] } | null = null;
  let envError = false;
  try {
    result = await loadCourse(id);
  } catch {
    envError = true;
  }

  if (envError) {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="rounded-xl bg-amber-50 dark:bg-amber-400/15 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          코스를 불러올 수 없습니다. 서버 환경설정(Supabase)을 확인해주세요.
        </p>
      </main>
    );
  }
  if (!result) notFound();

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-7 p-4 md:p-8">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold tracking-tightish text-brand-600">
          <span aria-hidden>💌</span> 공유받은 코스
        </span>
        <h1 className="text-[26px] font-bold leading-tight tracking-tightish text-ink md:text-[30px]">
          함께 떠날 데이트 코스
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          맛집 → 카페 → 놀거리 동선을 고려한 코스예요.
        </p>
      </header>
      <SharedCourseView
        course={result.course}
        emptyCategories={result.emptyCategories}
      />
    </main>
  );
}
