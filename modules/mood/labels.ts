// [무드필터] "조용할 가능성 높음" 솔직표시 문구화. (Step 4)
import type { ConfidenceBand, MoodId } from "@/types";
import { CONFIDENCE_HIGH_THRESHOLD, CONFIDENCE_MID_THRESHOLD } from "./rules";

/** 점수 → 신뢰도 밴드. 절대 단정하지 않음(AC-5). */
export function toConfidenceBand(score: number): ConfidenceBand {
  if (score >= CONFIDENCE_HIGH_THRESHOLD) return "high";
  if (score >= CONFIDENCE_MID_THRESHOLD) return "mid";
  return "low";
}

const MOOD_ADJECTIVE: Record<MoodId, string> = {
  quiet: "조용할",
  aesthetic: "감성있을",
  study: "공부하기 좋을",
  nightview: "야경이 좋을",
  value: "가성비가 좋을",
};

const BAND_SUFFIX: Record<ConfidenceBand, string> = {
  high: "가능성 높음",
  mid: "가능성 있음",
  low: "가능성 낮음",
};

/** 단일 무드 라벨. 예: "조용할 가능성 높음"(per-mood 표기). */
export function moodLabel(moodId: MoodId, band: ConfidenceBand): string {
  return `${MOOD_ADJECTIVE[moodId]} ${BAND_SUFFIX[band]}`;
}

/**
 * 선택 무드 전체에 대한 종합 적합도 라벨(단일 소스).
 * 카드 배지 등 "여러 무드를 합친 점수"를 표시할 때 사용. 절대 단정하지 않음(AC-5).
 */
const CONFIDENCE_BAND_LABEL: Record<ConfidenceBand, string> = {
  high: "선택한 무드와 어울릴 가능성 높음",
  mid: "선택한 무드와 어울릴 가능성 있음",
  low: "선택한 무드와는 다소 거리 있음",
};

export function confidenceBandLabel(band: ConfidenceBand): string {
  return CONFIDENCE_BAND_LABEL[band];
}
