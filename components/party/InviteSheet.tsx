"use client";

// [여행루트] 일행 초대 — 발급·복사·폐기·재발급. (V5-b)
//
// 화면 모양: 폰에서는 **아래에서 올라오는 시트**, 넓은 화면에서는 가운데 카드.
//   별도 페이지로 만들지 않은 이유는 편집기를 떠나지 않아야 하기 때문이다 —
//   "누구 부를까"는 일정을 보면서 하는 결정이라, 일정이 화면에서 사라지면 안 된다.
//
// 이 파일이 하는 일은 **그리기와 입력 모으기**뿐이다. 호출 순서·1회 노출 규칙은
//   modules/party/useInvites.ts 에, 권한 판정은 permissions.ts 에 있다.
import { Link2, Lock, TriangleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { TripInvite } from "@/types";
import {
  EXPIRY_PRESETS,
  INVITE_LABEL_MAX,
  inviteLabelTooLong,
  type ExpiryDays,
} from "@/modules/party/invite";
import {
  INVITABLE_ROLES,
  ROLE_DESCRIPTION,
  ROLE_LABEL,
} from "@/modules/party/permissions";
import { useInvites, type InvitableRole } from "@/modules/party/useInvites";
import InviteLinkReveal from "./InviteLinkReveal";
import InviteRow from "./InviteRow";

export interface InviteSheetProps {
  tripId: string;
  onClose: () => void;
}

/** 기본값을 "편집 가능 · 30일" 로 둔다 — 같이 짜자고 부르는 게 보통이다. */
const DEFAULT_ROLE: InvitableRole = "editor";
const DEFAULT_EXPIRY: ExpiryDays = 30;

export default function InviteSheet({ tripId, onClose }: InviteSheetProps) {
  const {
    invites,
    loading,
    busy,
    problem,
    freshToken,
    issue,
    revoke,
    reissue,
    dismissFreshToken,
  } = useInvites(tripId);

  const [role, setRole] = useState<InvitableRole>(DEFAULT_ROLE);
  const [label, setLabel] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<ExpiryDays>(DEFAULT_EXPIRY);

  // Esc 로 닫는다. 시트를 열어 둔 채 일정으로 돌아가고 싶은 게 가장 흔한 요구다.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** 방금 발급된 링크가 어느 줄인지 — 권한 이름을 붙여 주려면 알아야 한다. */
  const freshInvite: TripInvite | undefined = freshToken
    ? invites.find((i) => i.id === freshToken.inviteId)
    : undefined;

  return (
    // 뒤 배경을 눌러도 닫힌다. 버튼만으로 닫게 하면 폰에서 손가락이 멀다.
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="일행 초대"
        // 시트 안쪽 클릭이 배경까지 올라가면 입력하다가 닫힌다
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl glass-sheet p-5 pb-safe lg:max-w-lg lg:rounded-3xl lg:pb-5"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tightish text-ink">
              <Link2 aria-hidden size={18} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />일행 초대
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              링크를 아는 사람은 이 여행에 들어올 수 있어요
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft"
          >
            <X aria-hidden size={18} strokeWidth={1.75} />
          </button>
        </header>

        {/* ── 발급 ── */}
        <fieldset className="mt-4" disabled={busy}>
          <legend className="text-sm font-semibold text-ink">
            새 링크 만들기
          </legend>

          <div className="mt-2 flex gap-2">
            {INVITABLE_ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                aria-pressed={role === r}
                className={[
                  "flex-1 rounded-xl border px-3 py-2.5 text-left transition",
                  role === r
                    ? "border-ink bg-surface"
                    : "border-line bg-surface/60 hover:border-brand-300",
                ].join(" ")}
              >
                <span className="block text-sm font-semibold text-ink">
                  {ROLE_LABEL[r]}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-muted">
                  {ROLE_DESCRIPTION[r]}
                </span>
              </button>
            ))}
          </div>

          <label className="mt-3 block">
            <span className="text-xs font-medium text-muted">
              메모 (선택) — 내가 링크를 구분하려고 적는 거예요
            </span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="카톡방용"
              maxLength={200}
              className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted-soft"
            />
          </label>
          {inviteLabelTooLong(label) && (
            <p className="mt-1 text-xs text-muted-soft">
              메모는 {INVITE_LABEL_MAX}자까지만 저장돼요
            </p>
          )}

          <div className="mt-3">
            <span className="text-xs font-medium text-muted">유효기간</span>
            <div className="mt-1 flex gap-2">
              {EXPIRY_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setExpiresInDays(preset.days)}
                  aria-pressed={expiresInDays === preset.days}
                  className={[
                    "flex-1 rounded-xl border px-3 py-2 text-sm transition",
                    expiresInDays === preset.days
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-surface text-muted hover:border-brand-300",
                  ].join(" ")}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => issue({ role, label, expiresInDays })}
            disabled={busy}
            className="mt-4 w-full rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-paper transition hover:bg-brand-600 disabled:opacity-50"
          >
            {busy ? "만드는 중…" : "링크 만들기"}
          </button>
        </fieldset>

        {problem && (
          <p className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-400/15 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            {problem}
          </p>
        )}

        {freshToken && (
          <InviteLinkReveal
            token={freshToken.token}
            roleLabel={
              freshInvite ? ROLE_LABEL[freshInvite.role] : ROLE_LABEL[role]
            }
            onDismiss={dismissFreshToken}
          />
        )}

        {/* ── 목록 ── */}
        <section className="mt-6">
          <h3 className="text-sm font-semibold text-ink">
            만든 링크 {invites.length > 0 && `(${invites.length})`}
          </h3>

          {loading ? (
            <p className="mt-2 text-xs text-muted-soft">불러오는 중…</p>
          ) : invites.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted-soft">
              아직 만든 링크가 없어요
            </p>
          ) : (
            <ul className="mt-1">
              {invites.map((invite) => (
                <InviteRow
                  key={invite.id}
                  invite={invite}
                  busy={busy}
                  onRevoke={revoke}
                  onReissue={reissue}
                />
              ))}
            </ul>
          )}
        </section>

        {/* 저장되는 게 해시뿐이라는 사실은 숨길 게 아니라 **설명해야** 하는 것이다 —
            "왜 링크를 다시 못 보여주나"에 대한 유일한 답이기 때문이다. */}
        <p className="mt-5 text-xs leading-relaxed text-muted-soft">
          <Lock aria-hidden size={12} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />링크 주소는 저장하지 않고 지문(해시)만 남겨요. 그래서 만든 순간
          말고는 주소를 다시 보여줄 수 없어요. 끊은 링크는 기록으로 남습니다.
        </p>
        <p className="mt-1 text-xs text-muted-soft">
          <TriangleAlert aria-hidden size={12} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />지금은 목업이라 서버를 다시 켜면 만든 링크가 사라져요. (V4에서 저장
          연결)
        </p>
      </div>
    </div>
  );
}
