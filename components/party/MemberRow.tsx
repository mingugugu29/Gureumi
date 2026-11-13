"use client";

// [여행루트] 일행 목록 한 줄. (V5-c)
//
// 따로 떼어낸 이유는 InviteRow 와 같다 — 한 줄에 들어가는 정보(권한·활동량·나 표시)가
//   늘어나는 자리라서, 시트 안에 두면 목록을 손볼 때마다 발급 폼까지 다시 읽어야 한다.
import type { TripMember, TripRole } from "@/types";
import { ROLE_LABEL } from "@/modules/party/permissions";
import { SELF_LABEL } from "@/modules/party/votes";
import type { GurumiStyle } from "@/modules/companion/gurumiStyle";
import GurumiAvatar from "@/components/companion/GurumiAvatar";

export interface MemberRowProps {
  member: TripMember;
  /** 이 줄이 나인가 — 판정은 서버가 준 신원으로 부르는 쪽에서 한다. */
  isMe: boolean;
  /** 이 사람이 👍 를 누른 방문지 수. */
  voteCount: number;
  /** 이 사람이 담은 방문지 수. */
  addedCount: number;
  /** 이 사람의 구르미(고른 것 또는 들어온 순서 기본값). */
  gurumi: GurumiStyle;
  previewRole?: TripRole;
  onRoleChange?: (role: "editor" | "viewer") => void;
}

/** 권한별 칩 색 — RoleBanner 와 같은 기준이다(제한이 있는 쪽을 눈에 띄게). */
const TONE: Record<TripMember["role"], string> = {
  owner: "border-line bg-paper-soft text-muted",
  editor: "border-brand-200 bg-brand-50 text-brand-700",
  viewer: "border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-400/15 text-amber-800 dark:text-amber-300",
};

/** 참여일 — "11월 2일". 연도는 뺀다(여행 기간과 같은 해인 게 보통이다). */
function joinedLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // UTC 로 읽는다 — 로컬 시간으로 하면 한국(UTC+9)에서 날짜가 하루 밀린다(체크포인트 §5)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 참여`;
}

export default function MemberRow({
  member,
  isMe,
  voteCount,
  addedCount,
  gurumi,
  previewRole,
  onRoleChange,
}: MemberRowProps) {
  const shownRole = previewRole ?? member.role;
  /**
   * 활동 요약. 아무것도 안 한 사람은 **빈 문구 대신 참여일**을 보여준다 —
   * "0곳 담음 · 0곳 투표"는 숫자만 늘고 뜻이 없다. 주최자가 알고 싶은 건
   * "이 사람이 아직 안 봤구나"이고, 그건 참여일이 더 잘 말해 준다.
   */
  const activity = [
    addedCount > 0 ? `${addedCount}곳 담음` : null,
    voteCount > 0 ? `${voteCount}곳 투표` : null,
  ].filter(Boolean);

  return (
    <li className="flex items-center gap-3 border-b border-line/60 py-3 last:border-b-0">
      {/* 그 사람의 구르미(2026-11-13) — 예전엔 이름 첫 글자 동그라미였다. 나는 테두리로 구분한다. */}
      <span className={["grid h-10 w-10 shrink-0 place-items-center rounded-full", isMe ? "ring-2 ring-ink/70" : ""].join(" ")}>
        <GurumiAvatar style={gurumi} className="h-9 w-9" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-ink">
          {member.displayName}
          {isMe && (
            <span className="shrink-0 rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-medium text-paper">
              {SELF_LABEL}
            </span>
          )}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {activity.length > 0
            ? activity.join(" · ")
            : joinedLabel(member.joinedAt)}
        </p>
      </div>

      {onRoleChange ? (
        <select
          aria-label={`${member.displayName} 권한 미리보기`}
          value={shownRole}
          onChange={(event) => onRoleChange(event.target.value as "editor" | "viewer")}
          className={["shrink-0 rounded-full border px-2 py-1 text-xs", TONE[shownRole]].join(" ")}
        >
          <option value="editor">편집 가능</option>
          <option value="viewer">보기 전용</option>
        </select>
      ) : (
        <span className={["shrink-0 rounded-full border px-2 py-0.5 text-xs", TONE[shownRole]].join(" ")}>
          {ROLE_LABEL[shownRole]}
        </span>
      )}
    </li>
  );
}
