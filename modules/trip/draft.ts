// [여행루트] 여행 만들기(표지) 입력값 — 제목 제안·검증·URL 왕복. (V3-b)
// 순수함수 — 단위 테스트 대상. UI/네트워크 비의존.
import type { LatLng, MoodId } from "@/types";
import { MAX_TRIP_DAYS, dayCount } from "./schedule";

/** 표지에서 받는 입력 한 벌. */
export interface TripDraft {
  /** 사용자가 고친 제목. 비어 있으면 suggestTitle()을 쓴다. */
  title: string;
  /** 여행지 표시 이름(예: "전주"). */
  placeName: string;
  base: LatLng | null;
  /** `YYYY-MM-DD`. */
  startDate: string;
  endDate: string;
  moodIds: MoodId[];
}

export function emptyDraft(): TripDraft {
  return {
    title: "",
    placeName: "",
    base: null,
    startDate: "",
    endDate: "",
    moodIds: [],
  };
}

/** 몇 박 며칠인지. 당일치기는 nights 0. */
export function nightsAndDays(
  startDate: string,
  endDate: string,
): { nights: number; days: number } {
  const days = dayCount(startDate, endDate);
  return { nights: days - 1, days };
}

/** "1박2일" / "당일치기" 같은 기간 표현. */
export function durationLabel(startDate: string, endDate: string): string {
  const { nights, days } = nightsAndDays(startDate, endDate);
  return nights === 0 ? "당일치기" : `${nights}박${days}일`;
}

/**
 * 여행지·날짜로 제목을 제안한다. 사용자가 직접 고칠 수 있으므로 "제안"일 뿐이다.
 * 날짜가 아직 없으면 여행지만, 여행지도 없으면 빈 문자열.
 */
export function suggestTitle(
  placeName: string,
  startDate: string,
  endDate: string,
): string {
  const place = placeName.trim();
  if (!place) return "";
  if (!startDate || !endDate) return place;
  try {
    return `${place} ${durationLabel(startDate, endDate)}`;
  } catch {
    return place; // 날짜가 아직 올바르지 않은 중간 상태
  }
}

/**
 * 긴 주소에서 제목에 쓸 짧은 이름을 뽑는다.
 * 예) "대한민국 전라북도 전주시 완산구 태조로 44" → "전주시"
 * displayName(장소명)이 있으면 그걸 그대로 쓰는 게 가장 낫다.
 */
export function shortPlaceName(
  formattedAddress: string,
  displayName?: string,
): string {
  if (displayName?.trim()) return displayName.trim();
  const cleaned = formattedAddress.replace(/^대한민국\s*/, "").trim();
  if (!cleaned) return "";
  const tokens = cleaned.split(/\s+/);
  // "전라북도 전주시 …" 처럼 광역명이 앞에 오면 그다음(시/군/구)이 더 쓸모 있다
  const cityLike = tokens.find((t) => /(시|군|구)$/.test(t));
  return cityLike ?? tokens[0];
}

/** 사람이 읽을 수 있는 입력 오류 목록. 비어 있으면 만들 수 있다. */
export function validateDraft(draft: TripDraft): string[] {
  const errors: string[] = [];
  if (!draft.base) errors.push("여행지를 선택해 주세요.");
  if (!draft.startDate || !draft.endDate) {
    errors.push("여행 날짜를 선택해 주세요.");
    return errors;
  }
  try {
    const days = dayCount(draft.startDate, draft.endDate);
    if (days > MAX_TRIP_DAYS) {
      errors.push(`여행은 최대 ${MAX_TRIP_DAYS}일까지 만들 수 있어요.`);
    }
  } catch {
    errors.push("종료일이 시작일보다 앞설 수 없어요.");
  }
  return errors;
}

export function canCreate(draft: TripDraft): boolean {
  return validateDraft(draft).length === 0;
}

/**
 * 표지 입력 → URL 쿼리. 아직 DB 저장이 없어 편집기로 값을 넘기는 통로로 쓴다.
 * V4에서 저장이 붙으면 이 왕복은 "생성 API 호출 + /trip/{id} 이동"으로 바뀐다.
 */
export function draftToQuery(draft: TripDraft): URLSearchParams {
  const params = new URLSearchParams();
  const title = draft.title.trim() ||
    suggestTitle(draft.placeName, draft.startDate, draft.endDate);
  if (title) params.set("title", title);
  if (draft.placeName) params.set("place", draft.placeName);
  if (draft.base) {
    params.set("lat", draft.base.lat.toFixed(6));
    params.set("lng", draft.base.lng.toFixed(6));
  }
  if (draft.startDate) params.set("start", draft.startDate);
  if (draft.endDate) params.set("end", draft.endDate);
  if (draft.moodIds.length > 0) params.set("moods", draft.moodIds.join(","));
  return params;
}

const MOOD_IDS: MoodId[] = ["quiet", "aesthetic", "study", "nightview", "value"];

/** URL 쿼리 → 표지 입력. 값이 모자라거나 이상하면 null(기본 샘플로 폴백). */
export function queryToDraft(
  params: Record<string, string | string[] | undefined>,
): TripDraft | null {
  const one = (k: string): string => {
    const v = params[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };

  const lat = Number(one("lat"));
  const lng = Number(one("lng"));
  const startDate = one("start");
  const endDate = one("end");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (!startDate || !endDate) return null;

  const draft: TripDraft = {
    title: one("title"),
    placeName: one("place"),
    base: { lat, lng },
    startDate,
    endDate,
    moodIds: one("moods")
      .split(",")
      .filter((m): m is MoodId => (MOOD_IDS as string[]).includes(m)),
  };

  return canCreate(draft) ? draft : null;
}
