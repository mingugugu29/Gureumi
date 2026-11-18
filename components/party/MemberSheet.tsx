"use client";

// [여행루트] 일행 목록 — 누가 같이 짜고 있는지. (V5-c)
//
// 화면 모양은 InviteSheet 와 같다(폰: 아래에서 올라오는 시트 / 넓은 화면: 가운데 카드).
//   일부러 같게 둔다 — 편집기에서 올라오는 판은 둘 뿐이고, 모양이 다르면 둘 중 하나가
//   "다른 화면"처럼 느껴져서 돌아올 길을 찾게 된다.
//
// 📌 **모든 권한이 볼 수 있다.** 보기 전용에게도 보여주는 이유: 같이 짜는 사람이
//    누군지는 권한이 아니라 화면의 일부다(members 라우트 주석). 보기 전용이
//    "이 여행에 내가 혼자 있나?" 하고 헷갈리면 안 된다.
import { TriangleAlert, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ActorRef, Stop, TripRole } from "@/types";
import { sameActor } from "@/modules/party/identity";
import { useMembers } from "@/modules/party/useMembers";
import { addedByMember, votesByMember } from "@/modules/party/votes";
import MemberRow from "./MemberRow";
import { CommentComposer, CommentThread } from "./MemberComments";
import { useTripComments } from "@/modules/party/useTripComments";
import type { TripCommentView } from "@/modules/party/comments";
import GurumiPicker from "@/components/companion/GurumiPicker";
import { formatGurumiStyle, gurumiOf, type GurumiStyle } from "@/modules/companion/gurumiStyle";

export interface MemberSheetProps {
  tripId: string;
  role: TripRole;
  /**
   * 여행 전체의 방문지 — 사람별 "몇 곳 담음 / 몇 곳 투표"를 세는 재료.
   * 서버에 집계를 또 물어보지 않는 이유: 편집기가 이미 다 들고 있고, 목업에서는
   * 화면의 수(방금 담은 것 포함)가 서버보다 최신이다.
   */
  stops: readonly Stop[];
  /**
   * 권한 바꾸기 **미리보기**(이 브라우저에만 저장되는 V6-c 목업)를 켤지.
   * 저장한 여행에서는 끈다 — 서버 권한은 그대로인데 화면만 바뀌면 거짓말이 된다.
   */
  rolePreviewOn?: boolean;
  /** 내 구르미가 바뀌면 알린다 — 편집기 카드의 구르미도 같이 바뀌어야 한다. */
  onGurumiChange?: (style: GurumiStyle) => void;
  /** 나간 뒤 갈 곳을 부르는 쪽이 정한다(편집기는 router 를 들고 있다). */
  onLeave: (path: string) => void;
  /** 시트로 띄울 때만. inline 이면 쓰지 않는다. */
  onClose?: () => void;
  /**
   * 시트가 아니라 **화면 안에 바로** 펼친다(2026-11-17 오너: "클릭하지 않아도 일행들을 볼 수 있게").
   * 일행 탭에 그대로 놓이고, 닫기 버튼·어두운 배경·Esc 가 없다.
   */
  inline?: boolean;
  /**
   * 일행 코멘트를 사람 줄 아래에 붙일지(2026-11-18 오너: "일행 코멘트랑 일행 정보를 합치고 싶은데").
   * 초안 여행처럼 코멘트가 없는 곳은 끈다.
   */
  commentsOn?: boolean;
}

export default function MemberSheet({
  tripId,
  role,
  stops,
  rolePreviewOn = true,
  onGurumiChange,
  onLeave,
  onClose,
  inline = false,
  commentsOn = false,
}: MemberSheetProps) {
  const { members, me, loading, busy, problem, leave, setGurumi } = useMembers(tripId);
  const talk = useTripComments(tripId, commentsOn);
  const [pickingGurumi, setPickingGurumi] = useState(false);
  const myIndex = members.findIndex((m) => sameActor(m.actor, me?.actor ?? null));
  const myGurumi = myIndex >= 0 ? gurumiOf(members[myIndex].gurumi, myIndex) : null;

  /**
   * 코멘트를 사람 줄로 나눈다. 내 글은 내 줄로(서버가 "나"로 보내 준다 — 목업 주최자처럼 일행 기록 없이도 내 줄이 있다).
   * 목록에 없는 사람(나간 일행)의 글은 목록 끝에 따로 모은다 — 버리면 대화가 끊긴다.
   */
  const myMemberId = myIndex >= 0 ? members[myIndex].id : null;
  const byMember = new Map<string, TripCommentView[]>();
  const orphans: TripCommentView[] = [];
  for (const c of talk.comments) {
    const key = c.mine && myMemberId ? myMemberId : c.authorMemberId;
    if (key && members.some((m) => m.id === key)) {
      const list = byMember.get(key) ?? [];
      list.push(c);
      byMember.set(key, list);
    } else {
      orphans.push(c);
    }
  }

  async function pickGurumi(next: GurumiStyle) {
    if (await setGurumi(formatGurumiStyle(next))) onGurumiChange?.(next);
  }
  /** 나가기를 되묻는 중인지. `confirm()` 은 쓰지 않는다 — 이유는 아래 주석. */
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [previewRoles, setPreviewRoles] = useState<Record<string, TripRole>>({});

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(`gurumi:roles:${tripId}`) ?? "{}");
      if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        setPreviewRoles(Object.fromEntries(Object.entries(stored).filter(([, role]) => role === "editor" || role === "viewer")) as Record<string, TripRole>);
      }
    } catch {
      setPreviewRoles({});
    }
  }, [tripId]);

  function changePreviewRole(memberId: string, role: "editor" | "viewer") {
    const next = { ...previewRoles, [memberId]: role };
    setPreviewRoles(next);
    try { localStorage.setItem(`gurumi:roles:${tripId}`, JSON.stringify(next)); } catch { /* 저장이 막혀도 현재 화면에서는 바꿀 수 있다. */ }
  }

  // Esc 로 닫는다 (InviteSheet 와 같은 이유 — 일정으로 돌아가고 싶은 게 가장 흔하다)
  useEffect(() => {
    if (inline || !onClose) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, inline]);

  async function handleLeave() {
    const path = await leave();
    if (path) onLeave(path);
    else setConfirmingLeave(false); // 실패 사유는 problem 에 떠 있다
  }

  /**
   * 나가기를 보여줄까. **참여 기록이 있는 일행에게만**이다.
   *   · joined=false = 쿠키 없이 샘플을 보는 목업 주최자 → 나갈 참여가 애초에 없다
   *   · owner = 나가면 주인 없는 여행이 남는다(서버도 403 으로 막는다)
   */
  const canLeave = Boolean(me?.joined) && me?.role !== "owner";

  const body = (
    <>
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tightish text-ink">
              <Users aria-hidden size={18} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />일행 {members.length > 0 && `${members.length}명`}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {commentsOn ? "같이 가는 사람들과 한마디씩 — 모두에게 보여요" : "이 여행을 같이 보고 있는 사람들이에요"}
            </p>
          </div>
          {!inline && (
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft"
            >
              <X aria-hidden size={18} strokeWidth={1.75} />
            </button>
          )}
        </header>

        {rolePreviewOn && role === "owner" && members.length > 0 && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">권한 미리보기 · 선택은 이 브라우저의 표시만 바꿉니다. 실제 일행 권한은 바뀌지 않아요.</p>
        )}

        {loading ? (
          <p className="mt-4 text-xs text-muted-soft">불러오는 중…</p>
        ) : members.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted-soft">
            아직 일행이 없어요 — 일행 초대로 링크를 보내 보세요
          </p>
        ) : (
          <ul className="mt-3">
            {members.map((member, index) => (
              <MemberRow
                key={member.id}
                member={member}
                gurumi={gurumiOf(member.gurumi, index)}
                isMe={sameActor(member.actor, me?.actor ?? null)}
                voteCount={votesByMember(stops, member)}
                addedCount={addedByMember(stops, member)}
                previewRole={rolePreviewOn ? previewRoles[member.id] : undefined}
                onRoleChange={rolePreviewOn && role === "owner" && member.role !== "owner" ? (nextRole) => changePreviewRole(member.id, nextRole) : undefined}
                // 내 구르미 바꾸기는 내 줄 안에서(2026-11-17 오너) — 아래 따로 있던 칸은 없앴다
                gurumiEdit={
                  myGurumi && index === myIndex
                    ? {
                        open: pickingGurumi,
                        onToggle: () => setPickingGurumi((v) => !v),
                        picker: <GurumiPicker value={myGurumi} busy={busy} onChange={(next) => void pickGurumi(next)} />,
                      }
                    : undefined
                }
                showRole={role === "owner"}
                comments={commentsOn ? <CommentThread comments={byMember.get(member.id) ?? []} state={talk} /> : undefined}
              />
            ))}
          </ul>
        )}

        {/* 나간 일행이 남긴 말 — 줄이 없어 목록 끝에 누가 썼는지와 같이 */}
        {commentsOn && orphans.length > 0 && (
          <div className="mt-2 border-t border-line/60 pt-3">
            <p className="mb-1.5 text-xs font-medium text-muted-soft">목록에 없는 일행이 남긴 말</p>
            <CommentThread comments={orphans} state={talk} withAuthor />
          </div>
        )}

        {commentsOn && <CommentComposer state={talk} />}


        {problem && (
          <p className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-400/15 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            {problem}
          </p>
        )}

        {/* ── 나가기 ──
            되묻는다. 단 `confirm()` 은 쓰지 않는다 — 브라우저 모달은 폰 목업 **밖**에
            뜨고, 자동화가 거기 걸리면 그 뒤로 아무 명령도 못 받는다(§6-14, 초대 끊기와
            같은 판단). */}
        {canLeave && (
          <section className="mt-5 border-t border-line pt-4">
            {confirmingLeave ? (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-400/15 px-3 py-3">
                <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                  나가면 이 브라우저에서 <strong>{me?.displayName}</strong> 신원이
                  사라져요. 담아 둔 장소와 투표는 일정에 남지만, 다시 들어오려면
                  초대 링크가 필요하고 <strong>새 사람으로</strong> 들어옵니다.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingLeave(false)}
                    disabled={busy}
                    className="flex-1 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-medium text-ink disabled:opacity-50"
                  >
                    그냥 있기
                  </button>
                  <button
                    type="button"
                    onClick={handleLeave}
                    disabled={busy}
                    className="flex-1 rounded-xl bg-amber-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
                  >
                    {busy ? "나가는 중…" : "나가기"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingLeave(true)}
                className="text-xs text-muted underline transition hover:text-ink"
              >
                이 여행에서 나가기
              </button>
            )}
          </section>
        )}

        {/* 목업 주최자(쿠키 없이 샘플을 보는 경우)에게는 왜 나가기가 없는지 적어 준다 —
            버튼을 조용히 숨기기만 하면 고장으로 오해한다(RoleBanner 와 같은 태도). */}
        {me && !me.joined && (
          <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted-soft">
            지금은 <strong className="text-muted">주최자</strong>로 보고 있어요.
            초대 링크를 눌러 참여하면 이 자리에 일행으로 들어오고, 나가기도 생깁니다.
          </p>
        )}

        <p className="mt-3 text-xs text-muted-soft">
          <TriangleAlert aria-hidden size={12} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />지금은 목업이라 서버를 다시 켜면 참여 기록이 처음 상태로 돌아가요. (V4에서 저장 연결)
        </p>
    </>
  );

  if (inline) {
    return (
      <section aria-label="일행" className="glass-card mt-5 p-5">
        {body}
      </section>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="일행"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl glass-sheet p-5 pb-safe lg:max-w-lg lg:rounded-3xl lg:pb-5"
      >
        {body}
      </div>
    </div>
  );
}
