"use client";

// [여행루트] 🧭 최단거리로 정리 버튼 + 결과 한 줄 + 되돌리기. (v3-A, 2026-11-16)
//
// 계산은 modules/trip/optimizeOrder.ts, 상태는 RouteEditor 가 들고 있다. 여기는 그리기만.
// 거리는 **직선거리**라고 꼭 적는다 — 한국에선 실제 도보·차 경로를 받을 수 없어서
//   "8.1km" 만 적으면 실제 이동거리로 읽힌다.
import { Route } from "lucide-react";
import { formatSaving } from "@/modules/trip/optimizeOrder";
import { formatDistance } from "@/modules/trip/travel";

export type TidyState =
  | { kind: "already" }
  | { kind: "changed"; beforeM: number; afterM: number; canUndo: boolean }
  | null;

export interface TidyBarProps {
  state: TidyState;
  onTidy: () => void;
  onUndo: () => void;
}

export default function TidyBar({ state, onTidy, onUndo }: TidyBarProps) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onTidy}
        className="btn-glass px-3 py-1.5 text-xs sm:py-1"
      >
        <Route aria-hidden size={14} strokeWidth={1.5} /> 최단거리로 정리
      </button>

      <p role="status" aria-live="polite" className="min-w-0 text-xs text-muted">
        {state?.kind === "already" && "이미 최단거리 순서예요"}
        {state?.kind === "changed" && (
          <>
            직선거리{" "}
            <span className="line-through">{formatDistance(Math.round(state.beforeM))}</span>
            {" → "}
            {/* 핵심 숫자만 키운다(글래스 디자인 — 숫자로 위계) */}
            <strong className="text-sm font-semibold tabular-nums text-ink">{formatDistance(Math.round(state.afterM))}</strong>
            {formatSaving(state.beforeM, state.afterM) && ` · ${formatSaving(state.beforeM, state.afterM)}`}
          </>
        )}
      </p>

      {state?.kind === "changed" && state.canUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="rounded-full px-2 py-1 text-xs font-medium text-brand-700 underline underline-offset-2 hover:text-brand-600"
        >
          되돌리기
        </button>
      )}
    </div>
  );
}
