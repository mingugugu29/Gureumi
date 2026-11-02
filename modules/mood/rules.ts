// [무드필터] 옵션A 규칙표 타입/기본값/로더 (types/attrs → 무드 점수). (Step 4)
// 규칙 데이터는 DB(mood_rules)에서 관리해 코드 수정 없이 튜닝. DEFAULT_MOOD_RULES는
// 0001_init.sql 시드를 미러링한 폴백(DB 미연결 dev/테스트에서 사용).
import type { Category, MoodId } from "@/types";

export type SignalType =
  | "place_type"
  | "attribute"
  | "rating_band"
  | "review_count_band"
  | "keyword";

export interface MoodRule {
  moodId: MoodId;
  signalType: SignalType;
  signalValue: string;
  weight: number;
  /** 적용 카테고리 한정(null=공통). */
  category: Category | null;
}

/** 솔직표시 임계값(초기값, 실데이터로 튜닝 예정 — 계획 §12). */
export const CONFIDENCE_HIGH_THRESHOLD = 0.66;
export const CONFIDENCE_MID_THRESHOLD = 0.33;

/** 0001_init.sql 의 mood_rules 시드를 미러링한 기본 규칙집합. */
export const DEFAULT_MOOD_RULES: MoodRule[] = [
  // 조용한
  { moodId: "quiet", signalType: "place_type", signalValue: "library", weight: 1.0, category: null },
  { moodId: "quiet", signalType: "place_type", signalValue: "book_store", weight: 0.8, category: null },
  { moodId: "quiet", signalType: "place_type", signalValue: "park", weight: 0.6, category: "activity" },
  { moodId: "quiet", signalType: "place_type", signalValue: "bar", weight: -1.0, category: null },
  { moodId: "quiet", signalType: "place_type", signalValue: "night_club", weight: -1.0, category: null },
  { moodId: "quiet", signalType: "review_count_band", signalValue: "count>=1000", weight: -0.5, category: null },
  // 감성있는
  { moodId: "aesthetic", signalType: "place_type", signalValue: "cafe", weight: 0.5, category: "cafe" },
  { moodId: "aesthetic", signalType: "rating_band", signalValue: "rating>=4.3", weight: 0.6, category: null },
  { moodId: "aesthetic", signalType: "place_type", signalValue: "art_gallery", weight: 0.8, category: "activity" },
  { moodId: "aesthetic", signalType: "place_type", signalValue: "tourist_attraction", weight: 0.5, category: "activity" },
  { moodId: "aesthetic", signalType: "place_type", signalValue: "fast_food", weight: -0.6, category: null },
  { moodId: "aesthetic", signalType: "place_type", signalValue: "convenience_store", weight: -0.6, category: null },
  // 공부하기좋은
  { moodId: "study", signalType: "place_type", signalValue: "library", weight: 1.0, category: null },
  { moodId: "study", signalType: "place_type", signalValue: "book_store", weight: 0.8, category: null },
  { moodId: "study", signalType: "place_type", signalValue: "cafe", weight: 0.4, category: "cafe" },
  { moodId: "study", signalType: "place_type", signalValue: "bar", weight: -1.0, category: null },
  { moodId: "study", signalType: "place_type", signalValue: "night_club", weight: -1.0, category: null },
  // 야경좋은
  { moodId: "nightview", signalType: "place_type", signalValue: "tourist_attraction", weight: 0.7, category: "activity" },
  { moodId: "nightview", signalType: "place_type", signalValue: "park", weight: 0.4, category: "activity" },
  { moodId: "nightview", signalType: "attribute", signalValue: "open_after_20h", weight: 0.6, category: null },
  // 가성비
  { moodId: "value", signalType: "attribute", signalValue: "price_level_low", weight: 0.8, category: null },
  { moodId: "value", signalType: "rating_band", signalValue: "rating>=4.3", weight: 0.5, category: null },
  { moodId: "value", signalType: "place_type", signalValue: "meal_takeaway", weight: 0.4, category: "restaurant" },
  { moodId: "value", signalType: "attribute", signalValue: "price_level_high", weight: -0.8, category: null },
];

/**
 * DB(mood_rules)에서 규칙을 로드. 실패하거나 비어 있으면 DEFAULT_MOOD_RULES 폴백.
 * 서버에서만 호출(serverClient 사용).
 */
export async function loadMoodRules(): Promise<MoodRule[]> {
  try {
    const { serverClient } = await import("@/lib/supabase");
    const sb = serverClient();
    const { data, error } = await sb
      .from("mood_rules")
      .select("mood_id, signal_type, signal_value, weight, category");
    if (error || !data || data.length === 0) return DEFAULT_MOOD_RULES;
    return data.map((r) => ({
      moodId: r.mood_id as MoodId,
      signalType: r.signal_type as SignalType,
      signalValue: r.signal_value as string,
      weight: Number(r.weight),
      category: (r.category as Category | null) ?? null,
    }));
  } catch {
    return DEFAULT_MOOD_RULES;
  }
}
