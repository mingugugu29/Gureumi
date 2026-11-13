import { describe, expect, it } from "vitest";
import {
  NOTE_MAX_LENGTH,
  hoursForDate,
  hoursMissingText,
  isMockPlaceId,
  noteChanged,
  noteProblem,
  normalizeNote,
  photoState,
  photoStateText,
  priceLevelText,
  ratingText,
  weekdayNameKo,
  type PhotoState,
} from "@/modules/trip/stopDetail";

const REAL = "ChIJn1234567890";
const MOCK = "mock_d1_1";
const PHOTO = "places/ChIJn1234567890/photos/AbC-123_xyz";

describe("장소 상세 — 목업 판별", () => {
  it("목업 place_id 를 알아본다 (Google 에 물어볼 id 가 아니다)", () => {
    expect(isMockPlaceId(MOCK)).toBe(true);
    expect(isMockPlaceId(REAL)).toBe(false);
    expect(isMockPlaceId("sample_busan_1")).toBe(true); // 가져오기 예시 여행도 Google 에 묻지 않는다
  });
});

describe("장소 상세 — 평점", () => {
  it("평점이 없으면 줄 자체를 그리지 않는다", () => {
    expect(ratingText(undefined)).toBeNull();
    expect(ratingText(Number.NaN)).toBeNull();
  });

  it("평점만 있으면 평점만", () => {
    expect(ratingText(4.4)).toBe("★ 4.4");
  });

  it("리뷰 수가 있으면 같이 보여준다 — ★4.8 은 리뷰 3개와 2000개가 다른 말이다", () => {
    expect(ratingText(4.8, 2000)).toBe("★ 4.8 (리뷰 2,000)");
  });

  it("리뷰 0개는 '리뷰 0'이라고 적지 않는다 — 없는 것과 같다", () => {
    expect(ratingText(4.2, 0)).toBe("★ 4.2");
  });

  it("소수 한 자리로 고정한다 (4 → 4.0)", () => {
    expect(ratingText(4)).toBe("★ 4.0");
  });
});

describe("장소 상세 — 가격대", () => {
  it("모르면 null", () => {
    expect(priceLevelText(undefined)).toBeNull();
  });

  it("0은 무료다 — ₩ 0개를 그리면 빈 칸이 된다", () => {
    expect(priceLevelText(0)).toBe("무료");
  });

  it("1~4는 ₩ 개수로", () => {
    expect(priceLevelText(1)).toBe("₩");
    expect(priceLevelText(4)).toBe("₩₩₩₩");
  });

  it("범위를 벗어난 값도 ₩ 4개를 넘지 않는다", () => {
    expect(priceLevelText(9)).toBe("₩₩₩₩");
  });
});

describe("장소 상세 — 요일·영업시간", () => {
  it("날짜에서 한국어 요일을 뽑는다", () => {
    // 2026-11-07 은 토요일
    expect(weekdayNameKo("2026-11-07")).toBe("토요일");
    expect(weekdayNameKo("2026-11-08")).toBe("일요일");
  });

  it("날짜가 이상하면 null (지어내지 않는다)", () => {
    expect(weekdayNameKo("")).toBeNull();
    expect(weekdayNameKo("2026-11-7")).toBeNull();
    expect(weekdayNameKo("나중에")).toBeNull();
  });

  const HOURS = [
    "월요일: 오전 10:00 ~ 오후 9:00",
    "화요일: 휴무",
    "수요일: 오전 10:00 ~ 오후 9:00",
    "목요일: 오전 10:00 ~ 오후 9:00",
    "금요일: 오전 10:00 ~ 오후 10:00",
    "토요일: 오전 9:00 ~ 오후 10:00",
    "일요일: 오전 9:00 ~ 오후 8:00",
  ];

  it("그날 한 줄만 뽑는다", () => {
    expect(hoursForDate(HOURS, "2026-11-07")).toBe("토요일: 오전 9:00 ~ 오후 10:00");
  });

  it("**이름으로** 집는다 — 시작 요일이 달라져도 하루씩 밀리지 않는다", () => {
    // 일요일이 맨 앞인 로케일. 번호로 셌다면 여기서 틀린다.
    const sundayFirst = [HOURS[6], ...HOURS.slice(0, 6)];
    expect(hoursForDate(sundayFirst, "2026-11-07")).toBe(
      "토요일: 오전 9:00 ~ 오후 10:00",
    );
  });

  it("날짜가 미정이면 아무 줄도 집지 않는다", () => {
    expect(hoursForDate(HOURS, "")).toBeNull();
  });

  it("영업시간 자체가 없으면 null", () => {
    expect(hoursForDate(undefined, "2026-11-07")).toBeNull();
    expect(hoursForDate([], "2026-11-07")).toBeNull();
  });
});

describe("장소 상세 — 사진 상태", () => {
  it("목업 장소는 사진을 물어볼 id 가 없다", () => {
    expect(
      photoState({ placeId: MOCK, loading: false, note: null }),
    ).toBe("mock");
  });

  it("목업 판정이 로딩·사진보다 먼저다 — 부르지도 않을 것을 '찾는 중'이라 하면 거짓말이다", () => {
    expect(
      photoState({ placeId: MOCK, photoName: PHOTO, loading: true, note: null }),
    ).toBe("mock");
  });

  it("쓸 수 있는 photoName 이 있으면 ready", () => {
    expect(
      photoState({ placeId: REAL, photoName: PHOTO, loading: false, note: null }),
    ).toBe("ready");
  });

  it("형식이 깨진 photoName 은 ready 가 아니다 (프록시가 거부할 값이다)", () => {
    expect(
      photoState({
        placeId: REAL,
        photoName: "https://evil.example/x",
        loading: false,
        note: null,
      }),
    ).not.toBe("ready");
  });

  it("받아오는 중이면 loading", () => {
    expect(
      photoState({ placeId: REAL, loading: true, note: null }),
    ).toBe("loading");
  });

  it("못 받은 이유가 있으면 no-key", () => {
    expect(
      photoState({ placeId: REAL, loading: false, note: "키 없음" }),
    ).toBe("no-key");
  });

  it("받아왔는데 사진이 없으면 none — '키가 없다'고 하면 거짓말이다", () => {
    expect(
      photoState({ placeId: REAL, loading: false, note: null }),
    ).toBe("none");
  });

  it("ready 를 뺀 모든 상태에는 사람에게 할 말이 있다", () => {
    const states: PhotoState[] = ["mock", "loading", "no-key", "none"];
    for (const s of states) expect(photoStateText(s)).toBeTruthy();
    expect(photoStateText("ready")).toBeNull();
  });
});

describe("장소 상세 — 영업시간을 모를 때의 말", () => {
  it("경우마다 다른 말을 한다 — 네 경우가 같은 문장이면 안 된다", () => {
    const texts = new Set([
      hoursMissingText(MOCK, false, null),
      hoursMissingText(REAL, true, null),
      hoursMissingText(REAL, false, "키 없음"),
      hoursMissingText(REAL, false, null),
    ]);
    expect(texts.size).toBe(4);
  });

  it("사진 문구를 그대로 쓰지 않는다 — 사용자에게 무게가 다른 소식이다", () => {
    expect(hoursMissingText(MOCK, false, null)).not.toBe(photoStateText("mock"));
  });
});

describe("장소 상세 — 메모", () => {
  it("공백만 적으면 메모 없음(null)이다", () => {
    expect(normalizeNote("   ")).toBeNull();
    expect(normalizeNote("")).toBeNull();
  });

  it("앞뒤 공백은 떼고 저장한다", () => {
    expect(normalizeNote("  웨이팅 길다 ")).toBe("웨이팅 길다");
  });

  it("상한을 넘으면 잘라서 저장한다", () => {
    const long = "가".repeat(NOTE_MAX_LENGTH + 20);
    expect(normalizeNote(long)).toHaveLength(NOTE_MAX_LENGTH);
  });

  it("너무 길면 저장 전에 사람에게 말해 준다", () => {
    expect(noteProblem("가".repeat(NOTE_MAX_LENGTH))).toBeNull();
    expect(noteProblem("가".repeat(NOTE_MAX_LENGTH + 1))).toBeTruthy();
  });

  it("같은 값으로 다시 저장하지 않는다", () => {
    expect(noteChanged("웨이팅 길다", "웨이팅 길다")).toBe(false);
    expect(noteChanged("  웨이팅 길다  ", "웨이팅 길다")).toBe(false);
    expect(noteChanged("", null)).toBe(false);
  });

  it("지우는 것도 변경이다", () => {
    expect(noteChanged("", "웨이팅 길다")).toBe(true);
  });
});
