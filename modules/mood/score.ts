// [무드필터] 장소 → 무드 점수 계산 + 신뢰도(근사치). (Step 4)
// 순수함수 — 단위 테스트 대상. 네트워크/DB 의존 없음(규칙은 인자로 주입).
import type { MoodId, MoodScore, Place } from "@/types";
import type { MoodRule, SignalType } from "./rules";
import { moodLabel, toConfidenceBand } from "./labels";

/** 'rating>=4.3' 같은 밴드 표현식 평가. */
function matchesBand(expr: string, value: number | undefined): boolean {
  if (value === undefined) return false;
  const m = expr.match(/^(rating|count)\s*(>=|<=|>|<|=)\s*(\d+(?:\.\d+)?)$/);
  if (!m) return false;
  const op = m[2];
  const threshold = Number(m[3]);
  switch (op) {
    case ">=":
      return value >= threshold;
    case "<=":
      return value <= threshold;
    case ">":
      return value > threshold;
    case "<":
      return value < threshold;
    case "=":
      return value === threshold;
    default:
      return false;
  }
}

/** 영업시간 문자열에 야간(20시 이후) 영업 신호가 있는지 근사 판단. */
function opensAfter20h(openingHours?: string[]): boolean {
  if (!openingHours || openingHours.length === 0) return false;
  // "오후 9:00", "21:00", "10:00 PM" 등 다양한 표기를 느슨하게 매칭.
  return openingHours.some((line) => {
    if (/오후\s*([89]|1[01])(?::\d{2})?/.test(line)) return true; // 오후 8~11시
    if (/\b(20|21|22|23):\d{2}/.test(line)) return true; // 24h 표기
    if (/\b(8|9|10|11):\d{2}\s*PM/i.test(line)) return true; // 12h 표기
    return false;
  });
}

/** 단일 규칙이 장소에 매칭되는지. */
function ruleMatches(rule: MoodRule, place: Place): boolean {
  // 카테고리 한정 규칙은 같은 카테고리에서만 적용
  if (rule.category && rule.category !== place.category) return false;

  const signalType: SignalType = rule.signalType;
  switch (signalType) {
    case "place_type":
      return (
        place.primaryType === rule.signalValue ||
        (place.types?.includes(rule.signalValue) ?? false)
      );
    case "rating_band":
      return matchesBand(rule.signalValue, place.rating);
    case "review_count_band":
      // 'count>=1000' 형태
      return matchesBand(rule.signalValue, place.userRatingCount);
    case "attribute":
      switch (rule.signalValue) {
        case "price_level_low":
          return place.priceLevel !== undefined && place.priceLevel <= 1;
        case "price_level_high":
          return place.priceLevel !== undefined && place.priceLevel >= 3;
        case "open_after_20h":
          return opensAfter20h(place.openingHours);
        default:
          return false;
      }
    case "keyword":
      // 키워드 매칭은 옵션B(리뷰 분석)에서. MVP는 미적용.
      return false;
    default:
      return false;
  }
}

/**
 * 단일 무드에 대한 장소의 "정규화 적합도"(부호 있음, 상한 1).
 * = 매칭된 가중치 합 / 해당 무드의 가장 강한 양(+) 신호 가중치.
 * 음신호(예: quiet의 bar=-1.0)가 우세하면 음수가 될 수 있다(랭킹 차별화용).
 * 분모로 최대값을 쓰는 이유: 한 장소가 모든 양 신호를 동시에 만족할 수는 없으므로
 * (예: library는 book_store가 아님) 합산으로 나누면 정의적 신호를 완벽히 맞춰도
 * high 에 도달하지 못한다.
 */
export function moodFitRaw(
  place: Place,
  moodId: MoodId,
  rules: MoodRule[],
): number {
  const moodRules = rules.filter((r) => r.moodId === moodId);
  const positiveWeights = moodRules
    .filter((r) => r.weight > 0)
    .map((r) => r.weight);
  const maxWeight = positiveWeights.length ? Math.max(...positiveWeights) : 0;
  if (maxWeight <= 0) return 0;
  const raw = moodRules.reduce(
    (sum, r) => (ruleMatches(r, place) ? sum + r.weight : sum),
    0,
  );
  return Math.min(1, raw / maxWeight);
}

/**
 * 장소에 대해 선택된 무드들의 점수(0~1)와 신뢰도/라벨을 산출.
 * 표시용 점수는 음수를 0으로 클램프한다(AC-5 솔직표시; 음신호 차별화는 moodPenalty가 담당).
 */
export function scorePlace(
  place: Place,
  moodIds: MoodId[],
  rules: MoodRule[],
): MoodScore[] {
  return moodIds.map((moodId) => {
    const score = Math.max(0, moodFitRaw(place, moodId, rules));
    const confidence = toConfidenceBand(score);
    return {
      moodId,
      score,
      confidence,
      label: moodLabel(moodId, confidence),
    };
  });
}

/** 여러 무드 점수를 코스 선정용 단일 점수로 합산(평균). */
export function aggregateMoodScore(scores: MoodScore[]): number {
  if (scores.length === 0) return 0;
  return scores.reduce((s, m) => s + m.score, 0) / scores.length;
}

/**
 * 음신호 페널티(0~1). 선택 무드들에 대해 net-negative(음신호 우세) 정도의 평균.
 * 표시 점수와 분리해 랭킹에서만 사용 → 부적합 장소(예: quiet에 bar)를
 * "신호 없는 중립 장소"보다 아래로 정렬한다(High: 음신호 무력화 해소).
 */
export function moodPenalty(
  place: Place,
  moodIds: MoodId[],
  rules: MoodRule[],
): number {
  if (moodIds.length === 0) return 0;
  const sum = moodIds.reduce(
    (acc, moodId) => acc + Math.max(0, -moodFitRaw(place, moodId, rules)),
    0,
  );
  return sum / moodIds.length;
}
