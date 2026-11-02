// [여행루트] "이 사람은 이 여행에서 무슨 권한인가". (V5-b → V5-c 에서 쿠키를 보게 됨)
//
// ⚠️ 서버 전용.
//
// 왜 이 파일이 따로 있나
//   API 라우트는 권한을 서버에서 한 번 더 봐야 한다(permissions.ts 주석:
//   "버튼을 안 보여주는 것과 서버가 거부하는 것은 같은 규칙이어야 한다").
//   그 판정을 라우트마다 적으면 어디에 뭐가 있는지 아무도 모르게 된다 → 한 파일에 모은다.
//
// 📈 V5-b 와 달라진 점 (2026-11-02)
//   V5-b 에서는 "아는 목업 여행이면 **무조건** 주최자"였다. 그래서 보기 전용 링크로
//   들어와도 서버는 주최자로 취급했고, 그 사실을 파일 맨 위에 "진짜 인증이 아니다"로
//   적어 두고 넘어갔다. V5-c 에서 **게스트 쿠키 → 일행 목록 조회**가 들어오면서
//   이제 판정이 실제로 사람을 구분한다:
//     ① 게스트 쿠키가 있고 그 사람이 이 여행의 일행이면 → **그 사람의 권한**
//     ② 쿠키가 없으면 → 주최자 (목업: 로그인이 없으니 "내가 만든 여행을 여는 경우")
//     ③ 모르는 여행이면 → null (접근 불가)
//
//   아직 목업인 부분은 ②뿐이다. V4 에서 로그인이 붙으면 ② 가
//   `trips.owner_user_id = auth.uid()` 조회로 바뀌고, ① 은 그대로 간다.
//
// 주소창으로 권한을 바꾸는 장치는 **두지 않는다** — /trip/demo?as= 는 화면 미리보기
//   전용이고 서버까지 오지 않는다(demo/page.tsx 주석).
import type { ActorRef, TripRole } from "@/types";
import { mockTrip, MOCK_OWNER } from "@/modules/trip/mock";
import { findMember } from "./memberStore";
import { readGuestId } from "./guestSession";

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
 * 이 여행을 여는 주소. 참여를 마친 사람을 어디로 보낼지 정한다.
 *
 * ⚠️ 목업: 실제 여행 라우트(`/trip/[id]`)는 V4 에서 Supabase 와 함께 생긴다. 그때까지는
 *   새로 만든 여행(trip_draft)도 샘플 편집기로 보낸다 — 표지에서 만든 여행은 아직
 *   **아무 데도 저장되지 않아서** 다시 열 방법이 없기 때문이다. 들어온 사람에게
 *   "여행이 없다"는 빈 화면을 주는 것보다, 편집기가 어떻게 생겼는지 보여주는 쪽이 낫다.
 */
export function tripPath(tripId: string): string {
  return isKnownTrip(tripId) ? "/trip/demo" : "/";
}

/** 지금 이 요청을 보낸 사람이 이 여행에서 누구인가. */
export interface TripViewer {
  role: TripRole;
  actor: ActorRef;
  /** 표시용 이름. 권한의 근거가 아니다(identity.ts ②번 전제). */
  displayName: string;
  /**
   * 게스트 쿠키로 **실제 일행 기록을 찾아** 판정했는가.
   * false = 위 ②번(목업 주최자 기본값)이라는 뜻 — V4 에서 사라질 경로다.
   */
  joined: boolean;
}

/**
 * 요청자의 신원·권한. 접근할 수 없으면 null.
 *
 * 쿠키는 있는데 **이 여행의 일행은 아닌** 경우(다른 여행에 참여한 사람이 샘플을 구경)
 *   에도 ②번으로 떨어뜨린다. 거절하는 게 더 엄격해 보이지만, 목업에서는 샘플 여행이
 *   앱을 둘러보는 입구라 거기서 막으면 앱이 닫힌다. V4 에서 ②가 로그인 조회로 바뀌면
 *   이 경로는 자연히 "주최자가 아니면 거절"이 된다.
 */
export async function resolveTripViewer(
  tripId: string,
): Promise<TripViewer | null> {
  if (!isKnownTrip(tripId)) return null;

  const guestId = await readGuestId();
  if (guestId) {
    const member = findMember(tripId, { kind: "guest", id: guestId });
    if (member) {
      return {
        role: member.role,
        actor: member.actor,
        displayName: member.displayName,
        joined: true,
      };
    }
  }

  return {
    role: MOCK_OWNER.role,
    actor: MOCK_OWNER.actor,
    displayName: MOCK_OWNER.displayName,
    joined: false,
  };
}

/**
 * 요청자의 권한만. 접근할 수 없으면 null.
 *
 * 남겨 두는 이유: 라우트 대부분은 "무슨 권한이냐"만 알면 되고, 신원까지 받으면
 *   쓰지 않는 값을 들고 다니게 된다.
 */
export async function resolveTripRole(
  tripId: string,
): Promise<TripRole | null> {
  return (await resolveTripViewer(tripId))?.role ?? null;
}
