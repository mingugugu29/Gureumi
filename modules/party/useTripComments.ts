"use client";

// [여행루트] 일행 코멘트 불러오기·쓰기·지우기 훅. (2026-11-18 — TripComments 카드에서 떼어냄)
//
// 2026-11-18 오너: "일행 코멘트랑 일행 정보를 합치고 싶은데" → 코멘트는 일행 목록의 **사람 줄 아래**에 붙는다.
//   그래서 데이터(이 훅)와 그리기(MemberSheet·MemberComments)를 나눴다.
//
// 새 글은 **실시간 구독이 아니라 다시 읽기**로 받는다:
//   · 화면으로 돌아올 때(탭 전환·앱 복귀) · 보고 있는 동안 30초마다 · 내가 쓰거나 지운 직후.
//   실시간(Supabase Realtime)은 브라우저가 DB 에 직접 붙어야 해서 RLS 를 열어야 한다(0004 주석).
//   여행 코멘트는 몇 초 늦어도 괜찮은 대화라 그 문을 열 이유가 아직 없다.
import { useCallback, useEffect, useRef, useState } from "react";
import type { TripCommentView } from "./comments";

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

export interface TripCommentsState {
  comments: TripCommentView[];
  canWrite: boolean;
  loaded: boolean;
  problem: string | null;
  draft: string;
  setDraft: (next: string) => void;
  sending: boolean;
  deletingId: string | null;
  /** 시간 표시("3분 전")의 기준 — 다시 읽을 때마다 갱신 */
  now: number;
  send: () => Promise<void>;
  remove: (id: string) => Promise<void>;
  reload: () => Promise<void>;
}

/** enabled=false 면 아무것도 불러오지 않는다(초안 여행처럼 코멘트가 없는 곳). */
export function useTripComments(tripId: string, enabled: boolean): TripCommentsState {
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

  const reload = useCallback(async () => {
    if (!enabled) return;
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
  }, [base, enabled]);

  useEffect(() => {
    if (!enabled) return;
    void reload();
    const tick = () => {
      if (document.visibilityState === "visible") void reload();
    };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [reload, enabled]);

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
      await reload();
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
      await reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "코멘트를 지우지 못했어요");
    } finally {
      setDeletingId(null);
    }
  }

  return { comments, canWrite, loaded, problem, draft, setDraft, sending, deletingId, now, send, remove, reload };
}
