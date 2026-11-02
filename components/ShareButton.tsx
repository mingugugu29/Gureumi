"use client";

// 코스 저장 + 공유 URL 생성/복사. (Step 6, AC-12 / KPI① 계측)
import { useState } from "react";
import type { Course } from "@/types";

export interface ShareButtonProps {
  course: Course;
}

type State = "idle" | "saving" | "copied" | "error";

export default function ShareButton({ course }: ShareButtonProps) {
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState<string>("");

  const share = async () => {
    setState("saving");
    try {
      const res = await fetch("/api/course/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          anchor: course.anchor,
          radiusM: course.radiusM,
          moodIds: course.moodIds,
          totalDistM: course.totalDistM,
          slots: course.slots.map((s) => ({
            slotOrder: s.slotOrder,
            category: s.category,
            placeId: s.place.placeId,
            lat: s.place.location.lat,
            lng: s.place.location.lng,
            moodScore: s.moodScore,
            swapCount: s.swapCount,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "저장 실패");

      const url = `${window.location.origin}/course/${data.shareSlug}`;
      await navigator.clipboard.writeText(url).catch(() => {});
      setState("copied");
      setMessage(url);

      // KPI① 공유 이벤트
      fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "course_shared", courseId: data.id }),
      }).catch(() => {});
    } catch (e) {
      setState("error");
      setMessage(e instanceof Error ? e.message : "알 수 없는 오류");
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={state === "saving" || course.slots.length === 0}
        onClick={share}
        className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-50"
      >
        {state === "saving"
          ? "저장 중…"
          : state === "copied"
            ? "✅ 링크 복사됨"
            : "💾 저장 / 공유"}
      </button>
      {state === "copied" && (
        <p className="break-all text-xs text-muted">{message}</p>
      )}
      {state === "error" && <p className="text-xs text-amber-600">{message}</p>}
      {/* 완전 익명(§12): 로그인 없이 링크만으로 공유 → 비공개 아님을 솔직 표기 */}
      <p className="text-xs text-muted-soft">
        🔗 링크를 아는 사람은 누구나 이 코스를 볼 수 있어요.
      </p>
    </div>
  );
}
