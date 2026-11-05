"use client";

// "맞음/아니에요" 피드백 버튼. (Step 6, AC-13)
import { useState } from "react";
import type { MoodId } from "@/types";

export interface FeedbackButtonProps {
  placeId: string;
  courseId?: string;
  moodId?: MoodId;
}

type State = "idle" | "sending" | "done" | "error";

export default function FeedbackButton({
  placeId,
  courseId,
  moodId,
}: FeedbackButtonProps) {
  const [state, setState] = useState<State>("idle");

  const send = async (verdict: "match" | "mismatch") => {
    setState("sending");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, courseId, moodId, verdict }),
      });
      setState(res.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  };

  if (state === "done") {
    return <span className="text-xs text-muted-soft">피드백 감사합니다 🙏</span>;
  }

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-muted-soft">이 추천 어때요?</span>
      <button
        type="button"
        disabled={state === "sending"}
        onClick={() => send("match")}
        className="rounded-lg border border-line px-2 py-1 font-medium text-muted transition-colors hover:border-emerald-300 hover:bg-emerald-50 dark:bg-emerald-400/15 hover:text-emerald-700 dark:text-emerald-300 disabled:opacity-50"
      >
        👍 맞음
      </button>
      <button
        type="button"
        disabled={state === "sending"}
        onClick={() => send("mismatch")}
        className="rounded-lg border border-line px-2 py-1 font-medium text-muted transition-colors hover:border-rose-300 hover:bg-rose-50 dark:bg-rose-400/15 hover:text-rose-600 disabled:opacity-50"
      >
        👎 아니에요
      </button>
      {state === "error" && <span className="text-amber-600">전송 실패</span>}
    </div>
  );
}
