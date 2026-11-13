// [여행루트] 일행 권한 판정. (V5)
// 순수함수 — 단위 테스트 대상. 의존성 0.
//
// 왜 모듈로 떼어내는가:
//   기획서 §7-1 "권한은 프론트 숨김만으론 부족하다". 버튼을 안 보여주는 것과
//   서버가 거부하는 것은 **같은 규칙**이어야 한다. 규칙을 두 군데 적어 두면
//   언젠가 한쪽만 고쳐져서 조용히 뚫린다. 그래서 이 파일 하나만 보게 한다.
//
//   클라이언트 컴포넌트도 이 파일을 import 한다 → **node:fs 같은 서버 전용 의존성을
//   절대 들이지 말 것** (settings/keyStore 때 전 페이지가 500 났던 그 함정, 체크포인트 §6-7).
import type { TripRole } from "@/types";

/**
 * 권한으로 통제하는 행위 목록.
 * 이름은 `대상:동작` 꼴로 통일한다 — 서버 라우트에서 그대로 로그에 찍기 좋다.
 */
export type TripAction =
  // ── editor 이상 ──
  | "stop:add" // 방문지 담기
  | "stop:vote" // 👍 투표
  | "stop:reorder" // 순서 변경(드래그)
  | "stop:note" // 메모 남기기
  // ── 모든 권한(보기 전용 포함) ──
  //   코멘트는 일정을 바꾸지 않는 **대화**다. 보기 전용도 "여기 좋다"는 말은 할 수 있어야 한다.
  | "comment:write" // 일행 코멘트 쓰기·내 코멘트 지우기
  // ── owner 전용 ──
  | "stop:delete" // 방문지 삭제
  | "trip:dates" // 날짜·여행지 변경
  | "trip:delete" // 여행 삭제
  | "invite:manage" // 초대링크 발급·폐기
  | "member:manage" // 일행 권한 변경·내보내기
  | "comment:moderate"; // 남의 코멘트 지우기

/**
 * 권한별 허용 행위.
 *
 * 설계 결정: "owner 는 전부"를 와일드카드로 두지 않고 **전부 나열**한다.
 *   나중에 action 을 새로 추가할 때, 와일드카드면 owner 에게 자동으로 열려서
 *   "이것도 owner 가 해도 되나?"를 아무도 검토하지 않고 지나간다.
 *   나열해 두면 추가하는 사람이 세 줄 중 어디에 넣을지 한 번은 생각하게 된다.
 */
const ALLOWED: Record<TripRole, readonly TripAction[]> = {
  owner: [
    "stop:add",
    "stop:vote",
    "stop:reorder",
    "stop:note",
    "stop:delete",
    "trip:dates",
    "trip:delete",
    "invite:manage",
    "member:manage",
    "comment:write",
    "comment:moderate",
  ],
  editor: ["stop:add", "stop:vote", "stop:reorder", "stop:note", "comment:write"],
  viewer: ["comment:write"],
};

/** 이 권한으로 그 행위를 해도 되는가. 모든 권한 판정은 이 함수를 통과한다. */
export function can(role: TripRole, action: TripAction): boolean {
  return ALLOWED[role]?.includes(action) ?? false;
}

/** 권한 표시용 이름. */
export const ROLE_LABEL: Record<TripRole, string> = {
  owner: "주최자",
  editor: "편집 가능",
  viewer: "보기 전용",
};

/** 권한 한 줄 설명 — 초대링크 발급 화면에서 무엇을 주는지 알려주려고 둔다. */
export const ROLE_DESCRIPTION: Record<TripRole, string> = {
  owner: "일정·일행·링크까지 전부 관리할 수 있어요",
  editor: "장소를 담고 투표하고 순서를 바꿀 수 있어요",
  viewer: "일정을 볼 수만 있어요",
};

/** 행위 표시용 이름 — 거절 문구를 만들 때 쓴다. */
const ACTION_LABEL: Record<TripAction, string> = {
  "stop:add": "장소 담기",
  "stop:vote": "투표",
  "stop:reorder": "순서 변경",
  "stop:note": "메모 남기기",
  "stop:delete": "장소 삭제",
  "trip:dates": "날짜·여행지 변경",
  "trip:delete": "여행 삭제",
  "invite:manage": "초대 링크 관리",
  "member:manage": "일행 관리",
  "comment:write": "코멘트 남기기",
  "comment:moderate": "남의 코멘트 지우기",
};

/**
 * 막혔을 때 사람에게 보여줄 이유. 허용되면 null.
 *
 * 문구를 여기서 만드는 이유: 버튼 title 과 서버 403 응답이 같은 말을 해야
 *   "왜 안 되는지 모르겠다"는 상황이 안 생긴다.
 */
export function denialReason(
  role: TripRole,
  action: TripAction,
): string | null {
  if (can(role, action)) return null;
  const what = ACTION_LABEL[action];
  if (role === "viewer") {
    return `보기 전용으로 참여했어요 — ${what}은 할 수 없어요`;
  }
  return `${what}은 주최자만 할 수 있어요`;
}

/** 초대 링크로 줄 수 있는 권한. owner 는 줄 수 없다(오너 탈취 방지, 스키마 0004 제약과 동일). */
export const INVITABLE_ROLES = ["editor", "viewer"] as const;

/** 초대 링크에 실어도 되는 권한인가 — 서버가 요청 body 를 검증할 때 쓴다. */
export function isInvitableRole(
  value: unknown,
): value is (typeof INVITABLE_ROLES)[number] {
  return INVITABLE_ROLES.includes(value as never);
}

/** 문자열이 우리가 아는 권한인가 — 쿼리·DB 값을 믿지 않고 통과시킬 때 쓴다. */
export function isTripRole(value: unknown): value is TripRole {
  return value === "owner" || value === "editor" || value === "viewer";
}
