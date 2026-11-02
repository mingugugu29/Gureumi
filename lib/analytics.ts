// KPI 계측: events 테이블 적재. (Step 6, AC-14)
// KPI① = course_saved/course_shared ÷ course_generated
// KPI② = slot_swapped=0 무수정 완주 ÷ 전체
// KPI③ = Nearby 캐시 히트율 = nearby_cache(props.hit=true) ÷ nearby_cache 전체 (비용 절감 효과)
import { serverClient } from "./supabase";
import type { EventName } from "@/types";

/** 이벤트 1건 적재. 계측 실패는 비치명적(서비스 흐름을 막지 않음). */
export async function logEvent(
  name: EventName,
  courseId?: string | null,
  props?: Record<string, unknown>,
): Promise<void> {
  try {
    const sb = serverClient();
    await sb.from("events").insert({
      name,
      course_id: courseId ?? null,
      props: props ?? null,
    });
  } catch (err) {
    console.error(`logEvent(${name}) 실패(무시):`, err);
  }
}
