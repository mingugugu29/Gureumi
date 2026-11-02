// [추천엔진] 평점·거리·무드 종합 스코어 정렬. (Step 5)
// 순수함수 — 단위 테스트 대상.
import type { Place, ScoredPlace } from "@/types";

export interface RankInput {
  place: Place;
  moodScore: number; // 0~1 (표시용 클램프 점수)
  distanceM: number;
  /** 음신호 페널티(0~1). net-negative 장소를 중립보다 아래로 정렬. 기본 0. */
  moodPenalty?: number;
}

const WEIGHT_MOOD = 0.45;
const WEIGHT_RATING = 0.35;
const WEIGHT_DISTANCE = 0.2;

/** 거리 → 0~1 근접도(가까울수록 1). 1km 기준 감쇠. */
export function proximity(distanceM: number): number {
  return 1 / (1 + distanceM / 1000);
}

/** 단일 후보 종합 점수. 음신호 페널티로 부적합 장소는 음수까지 내려갈 수 있다. */
export function scoreOf(input: RankInput): number {
  const ratingNorm = (input.place.rating ?? 0) / 5;
  const distanceNorm = proximity(input.distanceM);
  return (
    WEIGHT_MOOD * input.moodScore +
    WEIGHT_RATING * ratingNorm +
    WEIGHT_DISTANCE * distanceNorm -
    WEIGHT_MOOD * (input.moodPenalty ?? 0)
  );
}

/** 후보들을 종합 점수 내림차순 정렬해 ScoredPlace[]로 반환. */
export function rankCandidates(inputs: RankInput[]): ScoredPlace[] {
  return inputs
    .map((i) => ({
      place: i.place,
      moodScore: i.moodScore,
      distanceM: i.distanceM,
      score: scoreOf(i),
    }))
    .sort((a, b) => b.score - a.score);
}
