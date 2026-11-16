"use client";

// [여행루트] 일행 코멘트 — 같이 가는 사람끼리 여행에 한마디씩 남긴다. (2026-11-13)
//
// 새 글은 **실시간 구독이 아니라 다시 읽기**로 받는다:
//   · 화면으로 돌아올 때(탭 전환·앱 복귀) · 보고 있는 동안 30초마다 · 내가 쓰거나 지운 직후.
//   실시간(Supabase Realtime)은 브라우저가 DB 에 직접 붙어야 해서 RLS 를 열어야 한다(0004 주석).
//   여행 코멘트는 몇 초 늦어도 괜찮은 대화라 그 문을 열 이유가 아직 없다.
import { MessagesSquare } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { COMMENT_MAX, commentTimeLabel, type TripCommentView } from "@/modules/party/comments";
import { DEFAULT_GURUMI, parseGurumiStyle } from "@/modules/companion/gurumiStyle";
import GurumiAvatar from "@/components/companion/GurumiAvatar";

export interface TripCommentsProps {
  tripId: string;
}

const POLL_MS = 30_000;

async function errorFrom(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string };
    if (json.error) return json.error;
  } catch {
    // 본문이 JSON 이 아닐 수 있다 — 아래 기본 문구
  }
  return `요청이 실패했어요 (${res.status})`;
}

export default function TripComments({ tripId }: TripCommentsProps) {
  const base = `/api/trip/${encodeURIComponent(tripId)}/comments`;
  const [comments, setComments] = useState<TripCommentView[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** 늦게 도착한 옛 응답이 새 목록을 덮지 않게 — 마지막으로 보낸 요청만 반영한다. */
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const res = await fetch(base, { cache: "no-store" });
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = (await res.json()) as { comments: TripCommentView[]; canWrite: boolean };
      if (mine !== seq.current) return;
      setComments(json.comments);
      setCanWrite(json.canWrite);
      setProblem(null);
      setNow(Date.now());
    } catch (e) {
      if (mine !== seq.current) return;
      setProblem(e instanceof Error ? e.message : "코멘트를 불러오지 못했어요");
    } finally {
      if (mine === seq.current) setLoaded(true);
    }
  }, [base]);

  useEffect(() => {
    void load();
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [load]);

  async function send() {
    const body = draft;
    if (!body.trim() || sending) return;
    setSending(true);
    setProblem(null);
    try {
      const res = await fetch(base, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) throw new Error(await errorFrom(res));
      // 보내는 사이 고쳐 쓴 글은 지우지 않는다 — 보낸 그 글이 그대로일 때만 비운다
      setDraft((current) => (current === body ? "" : current));
      await load();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "코멘트를 남기지 못했어요");
    } finally {
      setSending(false);
    }
  }

  async function remove(id: string) {
    setDeletingId(id);
    setProblem(null);
    try {
      const res = await fetch(`${base}/${encodeURIComponent(id)}`, { method: "DELETE" });
      // 이미 지워진 글(404)은 목표가 이뤄진 것이다 — 목록만 새로 읽는다
      if (!res.ok && res.status !== 404) throw new Error(await errorFrom(res));
      await load();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "코멘트를 지우지 못했어요");
    } finally {
      setDeletingId(null);
    }
  }

  const left = COMMENT_MAX - draft.length;

  return (
    <section aria-labelledby="trip-comments-title" className="glass-card mt-5 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="trip-comments-title" className="text-base font-semibold text-ink">
          <MessagesSquare aria-hidden size={16} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />일행 코멘트{comments.length > 0 ? ` ${comments.length}` : ""}
        </h2>
        <button type="button" onClick={() => void load()} className="rounded-full border border-line px-3 py-1 text-xs text-muted transition hover:border-brand-300 hover:text-brand-700">
          새로고침
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">같이 가는 일행 모두에게 보여요. 내 글은 내가, 다른 글은 주최자가 지울 수 있어요.</p>

      {problem && (
        <p role="alert" className="mt-2 text-xs text-amber-700">
          {problem}
        </p>
      )}

      {!loaded ? (
        <p className="mt-3 text-xs text-muted">불러오는 중…</p>
      ) : comments.length === 0 ? (
        <p className="mt-3 text-xs text-muted">아직 코멘트가 없어요. 첫 마디를 남겨 보세요.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {comments.map((c) => (
            <li key={c.id} className={`rounded-xl p-3 ${c.mine ? "bg-brand-50" : "bg-paper-soft"}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                  <GurumiAvatar style={parseGurumiStyle(c.authorGurumi) ?? DEFAULT_GURUMI} className="h-6 w-6" />
                  {c.authorName} · <time dateTime={c.createdAt}>{commentTimeLabel(c.createdAt, now)}</time>
                </p>
                {c.canDelete && (
                  <button
                    type="button"
                    onClick={() => void remove(c.id)}
                    disabled={deletingId === c.id}
                    aria-label={`${c.authorName}의 코멘트 지우기`}
                    className="text-xs text-muted underline-offset-2 hover:text-ink hover:underline disabled:opacity-50"
                  >
                    {deletingId === c.id ? "지우는 중…" : "지우기"}
                  </button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">{c.body}</p>
            </li>
          ))}
        </ul>
      )}

      {loaded && canWrite && (
        <form
          className="mt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <label htmlFor="trip-comment-input" className="sr-only">
            코멘트 쓰기
          </label>
          <textarea
            id="trip-comment-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Ctrl/⌘+Enter 로 보내기. 그냥 Enter 는 줄바꿈(폰 키보드와 같은 동작)
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                void send();
              }
            }}
            maxLength={COMMENT_MAX}
            rows={2}
            placeholder="일행에게 한마디 남기기"
            className="w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink"
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className={`text-xs ${left < 50 ? "text-amber-700" : "text-muted-soft"}`}>{left}자 남음</span>
            <button type="submit" disabled={sending || !draft.trim()} className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper disabled:opacity-50">
              {sending ? "보내는 중…" : "남기기"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
