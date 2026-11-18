"use client";

// [여행루트] 일행 줄 아래에 붙는 코멘트 + 맨 아래 쓰기 칸. (2026-11-18 오너: "일행 코멘트랑 일행 정보를 합치고 싶은데")
//
// 예전엔 "일행 코멘트" 카드가 따로 있었다. 이제 일행 목록 한 장 안에서
//   · 사람마다 그 사람이 남긴 말이 그 줄 바로 아래(CommentThread)
//   · 나간 일행의 말은 목록 끝에 "나간 일행"으로(CommentThread, 아바타 포함)
//   · 쓰기 칸은 맨 아래 하나(CommentComposer) — 쓰면 내 줄 아래에 붙는다.
// 데이터는 modules/party/useTripComments.ts.
import { COMMENT_MAX, commentTimeLabel, type TripCommentView } from "@/modules/party/comments";
import type { TripCommentsState } from "@/modules/party/useTripComments";
import { DEFAULT_GURUMI, parseGurumiStyle } from "@/modules/companion/gurumiStyle";
import GurumiAvatar from "@/components/companion/GurumiAvatar";

/** 한 사람(또는 나간 일행)의 코멘트 묶음. withAuthor: 줄 밖(나간 일행)이라 누가 썼는지 같이 보여 줄 때. */
export function CommentThread({
  comments,
  state,
  withAuthor = false,
}: {
  comments: readonly TripCommentView[];
  state: TripCommentsState;
  withAuthor?: boolean;
}) {
  if (comments.length === 0) return null;
  return (
    <ul className={withAuthor ? "space-y-1.5" : "mt-2 space-y-1.5 pl-[52px]"} aria-label="코멘트">
      {comments.map((c) => (
        <li key={c.id} className={`rounded-2xl rounded-tl-md px-3 py-2 ${c.mine ? "bg-brand-50" : "bg-paper-soft"}`}>
          <p className="whitespace-pre-wrap break-words text-sm text-ink">{c.body}</p>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-soft">
            {withAuthor && (
              <span className="flex items-center gap-1 font-medium text-muted">
                <GurumiAvatar style={parseGurumiStyle(c.authorGurumi) ?? DEFAULT_GURUMI} className="h-4 w-4" />
                {c.authorName}
              </span>
            )}
            <time dateTime={c.createdAt}>{commentTimeLabel(c.createdAt, state.now)}</time>
            {c.canDelete && (
              <button
                type="button"
                onClick={() => void state.remove(c.id)}
                disabled={state.deletingId === c.id}
                // 같은 사람 글이 여럿이면 이름만으로는 어느 글인지 모른다(Codex 7969d71) — 앞부분을 붙인다
                aria-label={`${c.authorName}의 코멘트 "${c.body.slice(0, 20)}${c.body.length > 20 ? "…" : ""}" 지우기`}
                className="ml-auto underline-offset-2 hover:text-ink hover:underline disabled:opacity-50"
              >
                {state.deletingId === c.id ? "지우는 중…" : "지우기"}
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 맨 아래 쓰기 칸 + 오류. 쓸 수 없는 사람에게는 안내도 없다(일행이면 보기 전용도 쓸 수 있다 — comments.ts). */
export function CommentComposer({ state }: { state: TripCommentsState }) {
  const left = COMMENT_MAX - state.draft.length;
  return (
    <div className="mt-4 border-t border-line/60 pt-4">
      {/* 예전 코멘트 카드의 안내·새로고침(Codex 7969d71) — 30초를 기다리지 않고 바로 볼 수 있게 */}
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-[11px] leading-snug text-muted-soft">
          일행 모두에게 보여요. 내 글은 내가, 다른 글은 주최자가 지울 수 있어요.
        </p>
        <button
          type="button"
          onClick={() => void state.reload()}
          className="shrink-0 rounded-full border border-line px-2.5 py-0.5 text-[11px] text-muted transition hover:border-brand-300 hover:text-brand-700"
        >
          새로고침
        </button>
      </div>
      {state.problem && (
        <p role="alert" className="mb-2 text-xs text-amber-700 dark:text-amber-300">
          {state.problem}
        </p>
      )}
      {!state.loaded ? (
        <p className="text-xs text-muted">코멘트 불러오는 중…</p>
      ) : (
        state.canWrite && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void state.send();
            }}
          >
            <label htmlFor="trip-comment-input" className="text-xs font-medium text-muted">
              일행에게 한마디 <span className="font-normal text-muted-soft">· 내 줄 아래에 남아요</span>
            </label>
            <textarea
              id="trip-comment-input"
              value={state.draft}
              onChange={(event) => state.setDraft(event.target.value)}
              onKeyDown={(event) => {
                // Ctrl/⌘+Enter 로 보내기. 그냥 Enter 는 줄바꿈(폰 키보드와 같은 동작)
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  void state.send();
                }
              }}
              maxLength={COMMENT_MAX}
              rows={2}
              placeholder="예) 2일차 카페 좋다!"
              className="mt-1 w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink"
            />
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className={`text-xs ${left < 50 ? "text-amber-700" : "text-muted-soft"}`}>{left}자 남음</span>
              <button
                type="submit"
                disabled={state.sending || !state.draft.trim()}
                className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper disabled:opacity-50"
              >
                {state.sending ? "보내는 중…" : "남기기"}
              </button>
            </div>
          </form>
        )
      )}
    </div>
  );
}
