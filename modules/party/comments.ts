// [여행루트] 일행 코멘트 — 글 검사와 "화면에 줄 모양" 만들기. 순수함수(단위 테스트 대상).
//
// 클라이언트도 글자 수 제한을 보려고 이 파일을 import 한다 → 서버 전용 의존성 금지.
//
// 규칙 (2026-11-13 정함)
//   · 일행이면 보기 전용도 쓸 수 있다(permissions "comment:write").
//   · 내 글은 내가, 남의 글은 주최자만 지운다("comment:moderate").
//   · 수정은 없다(1차). 잘못 썼으면 지우고 다시 쓴다.
//   · 작성자 이름은 글에 저장하지 않고 **지금 일행 목록에서** 붙인다. 나간 사람이면 "나간 일행".
import type { ActorRef, TripMember, TripRole } from "@/types";
import { can } from "./permissions";
import { sameActor } from "./identity";
import { DEFAULT_GURUMI, formatGurumiStyle, gurumiOf } from "@/modules/companion/gurumiStyle";

export const COMMENT_MAX = 500;
/** 한 번에 보여주는 최근 코멘트 수. 넘으면 오래된 것부터 안 보인다. */
export const COMMENTS_LIMIT = 100;
export const LEFT_MEMBER_NAME = "나간 일행";

/** 저장소가 돌려주는 코멘트 한 줄(DB·목업 공통). */
export interface StoredComment {
  id: string;
  tripId: string;
  author: ActorRef;
  body: string;
  createdAt: string;
}

/** 화면이 받는 모양. 신원(guest id)은 내보내지 않는다 — "내 글인가"만 알려 준다. */
export interface TripCommentView {
  id: string;
  body: string;
  createdAt: string;
  authorName: string;
  /** 쓴 사람의 구르미 "모양:색" — 코멘트 옆에 작게 그린다. 나간 사람은 원래 구르미. */
  authorGurumi: string;
  /**
   * 쓴 사람의 일행 목록 줄 id(TripMember.id) — 일행 목록에서 **그 사람 줄 아래**에 코멘트를 붙이는 데 쓴다
   * (2026-11-18 오너: 일행 정보와 코멘트 합치기). 일행 목록이 이미 내보내는 값이라 새로 드러나는 신원은 없다.
   * 나간 사람이면 null.
   */
  authorMemberId: string | null;
  mine: boolean;
  canDelete: boolean;
}

/** 글을 다듬어 검사한다. 앞뒤 공백을 지우고, 비었거나 너무 길면 이유를 돌려준다. */
export function normalizeCommentBody(raw: unknown): { value: string } | { error: string } {
  if (typeof raw !== "string") return { error: "코멘트를 입력해 주세요" };
  // 줄바꿈은 살리되 세 줄 넘게 비우지 않게 한다 — 스크롤만 길어진다.
  const value = raw.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (value.length === 0) return { error: "코멘트를 입력해 주세요" };
  if (value.length > COMMENT_MAX) return { error: `코멘트는 ${COMMENT_MAX}자까지 쓸 수 있어요` };
  return { value };
}

/** 이 사람이 이 코멘트를 지울 수 있는가. */
export function canDeleteComment(comment: Pick<StoredComment, "author">, viewer: ActorRef, role: TripRole): boolean {
  if (sameActor(comment.author, viewer)) return can(role, "comment:write");
  return can(role, "comment:moderate");
}

/** 저장된 코멘트들 → 화면 모양. 순서는 그대로 둔다(저장소가 오래된 것 → 새 것으로 준다). */
export function toCommentViews(
  comments: readonly StoredComment[],
  members: readonly TripMember[],
  viewer: ActorRef,
  role: TripRole,
): TripCommentView[] {
  return comments.map((c) => {
    const authorIndex = members.findIndex((m) => sameActor(m.actor, c.author));
    const author = authorIndex >= 0 ? members[authorIndex] : undefined;
    const mine = sameActor(c.author, viewer);
    return {
      id: c.id,
      body: c.body,
      createdAt: c.createdAt,
      authorName: mine ? "나" : (author?.displayName ?? LEFT_MEMBER_NAME),
      authorGurumi: formatGurumiStyle(author ? gurumiOf(author.gurumi, authorIndex) : DEFAULT_GURUMI),
      authorMemberId: author?.id ?? null,
      mine,
      canDelete: canDeleteComment(c, viewer, role),
    };
  });
}

/** "방금 / 3분 전 / 2시간 전 / 11월 3일" — 코멘트 옆 작은 글씨. */
export function commentTimeLabel(createdAt: string, now: number = Date.now()): string {
  const at = Date.parse(createdAt);
  if (Number.isNaN(at)) return "";
  const sec = Math.max(0, Math.round((now - at) / 1000));
  if (sec < 60) return "방금";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}분 전`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}시간 전`;
  const d = new Date(at);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
