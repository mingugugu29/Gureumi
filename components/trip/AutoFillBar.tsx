"use client";

// [여행루트] 루트 추천 결과 한 줄 + 되돌리기. (v3-H, 2026-11-16) — TidyBar 와 같은 자리·같은 규칙.
//   그 Day 를 또 고치면(배열이 바뀌면) RouteEditor 가 state 를 null 로 내려 안내째 숨긴다.
import { Route, Sparkles } from "lucide-react";

export interface AutoFillBarProps {
  count: number;
  missing: number;
  /** 샘플 후보로 채웠으면 그 이유 */
  sampleReason: string | null;
  onUndo: () => void;
}

export default function AutoFillBar({ count, missing, sampleReason, onUndo }: AutoFillBarProps) {
  return (
    <div role="status" className="glass-card mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-xs text-muted">
      <Route aria-hidden size={14} strokeWidth={1.5} className="text-ink" />
      <span>
        루트 추천으로 <strong className="text-sm font-semibold tabular-nums text-ink">{count}곳</strong>을 채웠어요
        {missing > 0 && ` · 후보가 모자라 ${missing}곳은 비웠어요`}
      </span>
      {sampleReason && (
        <span className="inline-flex items-center gap-1 text-muted-soft">
          <Sparkles aria-hidden size={12} strokeWidth={1.75} /> {sampleReason}
        </span>
      )}
      <button
        type="button"
        onClick={onUndo}
        className="ml-auto rounded-full px-2 py-1 font-medium text-brand-700 underline underline-offset-2 hover:text-brand-600"
      >
        되돌리기
      </button>
    </div>
  );
}
