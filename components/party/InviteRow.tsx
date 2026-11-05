"use client";

// [여행루트] 초대 링크 목록의 한 줄. (V5-b)
//
// 주소는 **일부러 안 보여준다.** 저장된 게 해시뿐이라 보여줄 수가 없고, 그게 설계다
//   (기획서 §7-1 / 체크포인트 §5 "초대 링크는 해시만 저장").
//   그래서 이 줄이 알려주는 건 "어떤 링크였는지"와 "지금 쓸 수 있는지"다.
import { useState } from "react";
import type { TripInvite } from "@/types";
import {
  INVITE_STATUS_LABEL,
  inviteStatus,
  type InviteStatus,
} from "@/modules/party/invite";
import { ROLE_LABEL } from "@/modules/party/permissions";

export interface InviteRowProps {
  invite: TripInvite;
  /** 쓰기 작업이 돌고 있으면 전부 잠근다 — 폐기와 재발급을 겹쳐 누르면 순서가 엉킨다. */
  busy: boolean;
  onRevoke: (inviteId: string) => void;
  onReissue: (invite: TripInvite) => void;
}

const STATUS_STYLE: Record<InviteStatus, string> = {
  active: "bg-brand-50 text-brand-700",
  revoked: "bg-paper-soft text-muted",
  expired: "bg-amber-50 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300",
};

/** `2026-11-02` 까지만. 시·분은 이 화면에서 쓸 데가 없다. */
function day(iso: string): string {
  return iso.slice(0, 10);
}

/** 기간 설명 한 줄. 무기한·만료를 같은 자리에서 말한다. */
function periodText(invite: TripInvite, status: InviteStatus): string {
  if (status === "revoked") return `${day(invite.revokedAt as string)}에 끊음`;
  if (!invite.expiresAt) return "기간 제한 없음";
  return status === "expired"
    ? `${day(invite.expiresAt)}에 만료`
    : `${day(invite.expiresAt)}까지`;
}

export default function InviteRow({
  invite,
  busy,
  onRevoke,
  onReissue,
}: InviteRowProps) {
  const status = inviteStatus(invite);
  /**
   * 끊기를 되묻는다. `confirm()` 을 쓰지 않는 이유는 두 가지다 —
   *   ① 브라우저 모달은 앱 바깥에 떠서 폰 목업 안에서는 프레임 밖에 뜬다
   *   ② 자동화(브라우저 테스트)가 모달에 걸려 그 뒤로 아무 명령도 못 받는다
   * 되묻는 이유: 이미 그 링크로 들어와 있는 일행이 다음에 열 때 막힌다. 취소가 안 되는 일이다.
   */
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium text-ink">
          <span
            className={[
              "rounded-full px-2 py-0.5 text-xs font-semibold",
              STATUS_STYLE[status],
            ].join(" ")}
          >
            {INVITE_STATUS_LABEL[status]}
          </span>
          <span className="truncate">
            {invite.label ?? ROLE_LABEL[invite.role]}
          </span>
        </p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {ROLE_LABEL[invite.role]} · {day(invite.createdAt)} 발급 ·{" "}
          {periodText(invite, status)}
        </p>
      </div>

      <div className="flex shrink-0 gap-2">
        {/* 재발급은 끊긴 링크에도 보여준다 — "다시 보내 달라"는 요청에 답하는 길이다.
            살아 있는 링크에 누르면 그 링크는 끊긴다(라우트 주석의 순서). */}
        <button
          type="button"
          onClick={() => onReissue(invite)}
          disabled={busy}
          title="이 링크를 끊고 같은 조건으로 새로 만들어요"
          className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted transition hover:border-brand-300 hover:text-brand-700 disabled:opacity-50"
        >
          재발급
        </button>
        {status === "active" &&
          (confirming ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  onRevoke(invite.id);
                }}
                disabled={busy}
                className="rounded-full bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
              >
                정말 끊기
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted"
              >
                취소
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={busy}
              title="이 링크로는 더 들어올 수 없게 해요"
              className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 transition hover:border-amber-300 disabled:opacity-50"
            >
              끊기
            </button>
          ))}
      </div>
    </li>
  );
}
