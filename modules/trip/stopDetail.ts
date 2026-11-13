// [여행루트] 장소 상세 시트의 계산·문구. (V6-b)
//
// 순수함수 — 단위 테스트 대상. 서버 전용 모듈(node:fs 등) 금지(§6-7).
//
// 왜 모듈로 떼어내는가
//   상세 시트는 "모르는 걸 모른다고 말해야 하는" 화면이다. 샘플 장소인지, 키가 없어서
//   못 받은 건지, 그 장소에 사진이 원래 없는 건지 — 세 경우가 전부 "사진이 안 보인다"로
//   보이는데, 화면에 적을 말은 서로 다르다. 그 판정을 컴포넌트 JSX 안에 삼항연산자로
//   늘어놓으면 어느 경우가 빠졌는지 아무도 셀 수 없다. 여기서 한 번에 가른다.
//
// 💰 비용 규칙 (기획서 §8-2 1번·3번)
//   사진은 **상세 시트에서 1장만, 탭했을 때** 지연 로드한다. 이 모듈은 "지금 사진을
//   보여줘도 되는가"를 판정하는 쪽만 맡고, 실제 로드는 컴포넌트가 한다.
import type { Place } from "@/types";
import { isValidPhotoName } from "@/modules/recommendation/photo";

/**
 * 목업 장소의 place_id 접두사. `modules/trip/mock.ts` 의 `mock_${dayId}_${i}` 와 같은 약속이다.
 *
 * ⚠️ V4에서 목업이 사라지면 이 상수와 {@link isMockPlaceId} 도 함께 지운다.
 *   그때 지워야 할 것을 알아보게 하려고 접두사를 한 군데에만 둔다.
 */
export const MOCK_PLACE_ID_PREFIX = "mock_";

/** 가져오기용 **예시 여행**(sampleTrips.ts)의 장소 접두사. 이것도 Google place id 가 아니다. (2026-11-13) */
export const SAMPLE_PLACE_ID_PREFIX = "sample_";

/** 샘플·예시 데이터의 장소인가 — 그렇다면 Google 에 물어볼 place_id 가 애초에 없다. */
export function isMockPlaceId(placeId: string): boolean {
  return placeId.startsWith(MOCK_PLACE_ID_PREFIX) || placeId.startsWith(SAMPLE_PLACE_ID_PREFIX);
}

// ──────────────────────────────────────────────────────────────
// 표시 — 숫자를 사람 말로
// ──────────────────────────────────────────────────────────────

/**
 * 평점 한 줄. 평점이 없으면 null(그 줄을 아예 그리지 않는다).
 *
 * 리뷰 수를 같이 보여주는 이유: ★4.8 은 리뷰가 3개일 때와 2,000개일 때 전혀 다른 말이다.
 *   하나만 보여주면 화면이 실제보다 확신 있는 척을 한다.
 */
export function ratingText(rating?: number, count?: number): string | null {
  if (rating == null || !Number.isFinite(rating)) return null;
  const head = `★ ${rating.toFixed(1)}`;
  if (count == null || !Number.isFinite(count) || count <= 0) return head;
  return `${head} (리뷰 ${count.toLocaleString("ko-KR")})`;
}

/** 가격대. Google priceLevel 0~4 → "무료" / ₩ 반복. 모르면 null. */
export function priceLevelText(level?: number): string | null {
  if (level == null || !Number.isFinite(level)) return null;
  const n = Math.round(level);
  if (n <= 0) return "무료";
  if (n > 4) return "₩".repeat(4);
  return "₩".repeat(n);
}

/** `YYYY-MM-DD` → 한국어 요일 이름("월요일"). 날짜가 이상하면 null. */
export function weekdayNameKo(isoDate: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  const [, y, mo, d] = m;
  // UTC 로 만든다 — 로컬 타임존에 따라 날짜가 하루 밀리는 걸 막는다(schedule.ts 와 같은 이유)
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (Number.isNaN(date.getTime())) return null;
  const NAMES = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
  return NAMES[date.getUTCDay()] ?? null;
}

/**
 * 영업시간 7줄 중 **그날 하루**만 뽑는다.
 *
 * 인덱스로 집지 않는 이유: Google 의 weekdayDescriptions 는 로케일에 따라 시작 요일이
 *   다르다(월요일 시작인 곳도 일요일 시작인 곳도 있다). 번호로 세면 어느 날 조용히
 *   한 칸씩 밀린다 — 영업시간은 틀리면 사람이 헛걸음하는 정보라 이름으로 맞춘다.
 *
 * @param isoDate 그 Day 의 날짜. 미정이면 빈 문자열 → 뽑지 않고 null.
 */
export function hoursForDate(
  openingHours: readonly string[] | undefined,
  isoDate: string,
): string | null {
  if (!openingHours || openingHours.length === 0) return null;
  const name = weekdayNameKo(isoDate);
  if (!name) return null;
  return openingHours.find((line) => line.startsWith(name)) ?? null;
}

// ──────────────────────────────────────────────────────────────
// 사진 — 보여줄 수 있는가, 못 보여주면 왜인가
// ──────────────────────────────────────────────────────────────

/**
 * 사진 상태. `ready` 일 때만 탭해서 불러올 수 있고, 나머지는 **이유를 적는다**.
 *   - `ready`    : photoName 이 있다 → 탭하면 1장 불러온다
 *   - `mock`     : 샘플 장소 → Google 에 물어볼 id 가 없다
 *   - `loading`  : 상세를 받아오는 중
 *   - `no-key`   : 서버에 장소 키가 없다(또는 호출이 거부됐다)
 *   - `none`     : 받아왔지만 그 장소에 등록된 사진이 없다
 */
export type PhotoState = "ready" | "mock" | "loading" | "no-key" | "none";

export interface PhotoStatusInput {
  placeId: string;
  /** 상세에서 받은 사진 resource name(없으면 undefined). */
  photoName?: string;
  /** 상세를 받아오는 중인가. */
  loading: boolean;
  /** 상세를 못 받은 이유(키 없음 등). 정상이면 null. */
  note: string | null;
}

/** 사진을 보여줄 수 있는지 한 번에 가른다. 화면은 이 결과만 보고 그린다. */
export function photoState(input: PhotoStatusInput): PhotoState {
  if (isMockPlaceId(input.placeId)) return "mock";
  if (input.photoName && isValidPhotoName(input.photoName)) return "ready";
  if (input.loading) return "loading";
  if (input.note) return "no-key";
  return "none";
}

/** 사진을 못 보여줄 때 화면에 적는 말. `ready` 면 적을 말이 없으므로 null. */
export function photoStateText(state: PhotoState): string | null {
  switch (state) {
    case "ready":
      return null;
    case "mock":
      return "샘플 장소라 실제 사진이 없어요 — 진짜 데이터를 연결하면(V4) 보입니다";
    case "loading":
      return "사진을 찾아보는 중…";
    case "no-key":
      return "장소 키가 없어서 사진을 가져오지 못했어요";
    case "none":
      return "이 장소에는 등록된 사진이 없어요";
  }
}

/**
 * 영업시간을 못 보여줄 때 적는 말. 사진과 **문구를 공유하지 않는다** —
 *   "사진이 없다"와 "영업시간을 모른다"는 사용자에게 무게가 다른 소식이다.
 */
export function hoursMissingText(
  placeId: string,
  loading: boolean,
  note: string | null,
): string {
  if (isMockPlaceId(placeId)) return "샘플 장소라 영업시간이 없어요 (V4에서 연결)";
  if (loading) return "영업시간을 찾아보는 중…";
  if (note) return "장소 키가 없어서 영업시간을 가져오지 못했어요";
  return "영업시간이 등록되지 않은 장소예요";
}

// ──────────────────────────────────────────────────────────────
// 메모 — 상세 시트에서 고친다 (권한 stop:note)
// ──────────────────────────────────────────────────────────────

/**
 * 메모 글자 수 상한. 카드에서 한 줄로 truncate 되는 값이라 길게 받을 이유가 없고,
 *   상한이 없으면 목록 카드가 사실상 메모장이 된다.
 */
export const NOTE_MAX_LENGTH = 120;

/**
 * 입력값 → 저장할 메모. 공백만 남으면 null(= 메모 없음)이다.
 *   빈 문자열로 저장하지 않는 이유: 화면은 `note &&` 로 그리므로 "" 와 null 이 같은
 *   그림이 되는데, 둘이 섞여 있으면 DB 를 들여다볼 때 어느 쪽이 지운 건지 알 수 없다.
 */
export function normalizeNote(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length === 0 ? null : trimmed.slice(0, NOTE_MAX_LENGTH);
}

/** 메모가 너무 길면 사람에게 보여줄 말. 괜찮으면 null. */
export function noteProblem(raw: string): string | null {
  if (raw.trim().length > NOTE_MAX_LENGTH) {
    return `메모는 ${NOTE_MAX_LENGTH}자까지 쓸 수 있어요`;
  }
  return null;
}

/** 저장할 게 있는가 — 같은 값으로 다시 쓰는 요청을 막는다. */
export function noteChanged(raw: string, current: string | null): boolean {
  return normalizeNote(raw) !== (current ?? null);
}
