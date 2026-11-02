// [여행루트] "이 사람은 이 여행에서 무슨 권한인가" — **목업 판정**. (V5-b)
//
// ⚠️ 서버 전용. 그리고 **지금은 진짜 인증이 아니다.**
//
// 왜 이 파일이 따로 있나
//   V5-b 의 API 라우트는 권한을 서버에서 한 번 더 봐야 한다(permissions.ts 주석:
//   "버튼을 안 보여주는 것과 서버가 거부하는 것은 같은 규칙이어야 한다").
//   그런데 Supabase·로그인이 아직 없다. 그렇다고 라우트 안에 "일단 다 통과" 를
//   적어 두면, 나중에 그 줄이 어디 숨어 있는지 아무도 모른다.
//   → 믿을 수 없는 판정을 **한 파일에 모아 놓고 이름으로 티를 낸다.**
//      V4 에서 이 파일만 Supabase 조회(trips.owner_*, trip_members.role)로 바꾸면 끝난다.
//
// 지금 규칙: 우리가 아는 목업 여행이면 주최자, 모르는 id 면 접근 불가.
//   주소창으로 권한을 바꿀 수 있는 장치는 **두지 않는다** — /trip/demo?as= 는 화면 미리보기
//   전용이고 서버까지 오지 않는다(demo/page.tsx 주석).
import type { TripRole } from "@/types";
import { mockTrip } from "@/modules/trip/mock";

/** 목업 여행의 제목 — 초대받은 사람에게 "무슨 여행에 초대됐는지" 보여주려면 필요하다. */
const MOCK_TRIP_TITLES: Record<string, string> = {
  [mockTrip().id]: mockTrip().title,
  trip_draft: "새 여행",
};

/** 우리가 아는 여행인가. */
export function isKnownTrip(tripId: string): boolean {
  return tripId in MOCK_TRIP_TITLES;
}

/** 여행 제목. 모르는 여행이면 null. */
export function tripTitle(tripId: string): string | null {
  return MOCK_TRIP_TITLES[tripId] ?? null;
}

/**
 * 이 요청자의 권한. 접근할 수 없으면 null.
 *
 * ⚠️ 목업: 아는 여행이면 전부 주최자다. 로그인·게스트 쿠키를 보지 않는다.
 *   그래서 **이 함수가 null 을 주는 경우만 신뢰할 수 있다**(모르는 여행 차단).
 *   "주최자다"는 쪽은 V4 에서 진짜가 된다.
 */
export function resolveTripRole(tripId: string): TripRole | null {
  return isKnownTrip(tripId) ? "owner" : null;
}
