// [동행] 지금이 하루 중 언제인가. (2026-11-05)
//
// 순수함수 — 단위 테스트 대상. 의존성 0.
//
// 어디에 쓰나
//   **표지(`/`)의 구르미 무대**다. 표지에는 여행도 날짜도 없어서 **날씨를 알 방법이 없다** —
//   위치 권한을 물어야 하는데, 첫 화면에서 묻는 건 대개 거부당하고 한 번 거부되면
//   브라우저가 다시 묻지 않는다(그래서 지도에서도 버튼을 기다린다).
//   시간은 **아무에게도 묻지 않고** 알 수 있다. 그래서 표지의 바탕은 시간이 맡는다.
//
// 편집기 쪽 무대는 시간이 아니라 **그날 날씨**가 바탕이다 — 거기선 "언제 보고 있나"가
//   아니라 "그날 어떤 날인가"가 궁금한 것이기 때문이다(stage.ts 의 `weatherSky`).

/** 하루를 다섯 토막으로. 더 잘게 나눠 봐야 작은 무대에서는 구분이 안 된다. */
export type Daypart = "dawn" | "morning" | "afternoon" | "sunset" | "night";

/**
 * 시각(0~23) → 하루의 토막.
 *
 * 경계를 계절에 맞춰 움직이지 않는 이유: 해 뜨는 시각은 겨울과 여름이 두 시간쯤 다른데,
 *   그걸 맞추려면 위도와 날짜가 필요하다. 이 무대가 주는 건 **기분이지 천문 정보가 아니다** —
 *   "저녁 같다"는 느낌이면 충분하고, 틀려도 아무도 손해 보지 않는다.
 */
export function daypartOf(hour: number): Daypart {
  const h = Math.floor(hour);
  if (!Number.isFinite(h)) return "afternoon";
  if (h >= 5 && h < 8) return "dawn";
  if (h >= 8 && h < 11) return "morning";
  if (h >= 11 && h < 17) return "afternoon";
  if (h >= 17 && h < 20) return "sunset";
  return "night";
}

/** 지금 이 순간의 토막. 보는 사람의 시간대를 쓴다(서버 시간이 아니다). */
export function currentDaypart(now: Date = new Date()): Daypart {
  return daypartOf(now.getHours());
}

/** 사람이 읽을 이름 — 접근성 라벨에 쓴다("밤의 구르미"). */
export const DAYPART_LABEL: Record<Daypart, string> = {
  dawn: "새벽",
  morning: "아침",
  afternoon: "낮",
  sunset: "노을",
  night: "밤",
};

/** 이 토막에 구르미가 졸고 있어야 하는가 — 새벽·밤이면 그렇다. */
export function isSleepyHour(daypart: Daypart): boolean {
  return daypart === "night" || daypart === "dawn";
}
