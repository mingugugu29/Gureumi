"use client";

// [여행루트] 도보 / 차 전환. (V6-a 기획서 §7 "Stop 간 이동시간/거리 — 도보·차 토글")
//
// 라디오가 아니라 두 칸 세그먼트로 두는 이유: 선택지가 둘이고 늘 둘 다 보여야 한다.
// 폰에서 손가락으로 누를 칸(최소 44px)을 확보하려고 py 를 크게 잡고 sm 부터 줄인다.
import { TRAVEL_MODES, type TravelMode } from "@/modules/trip/travel";
import TravelModeIcon from "./TravelModeIcon";

export interface TravelModeToggleProps {
  mode: TravelMode;
  onChange: (mode: TravelMode) => void;
}

export default function TravelModeToggle({ mode, onChange }: TravelModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="이동수단"
      className="inline-flex shrink-0 rounded-full border border-line bg-surface p-0.5"
    >
      {TRAVEL_MODES.map((m) => {
        const active = m.id === mode;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange(m.id)}
            aria-pressed={active}
            className={[
              "rounded-full px-3 py-1.5 text-xs font-medium transition sm:py-1",
              active
                ? "bg-ink text-paper"
                : "text-muted hover:text-brand-700",
            ].join(" ")}
          >
            <span className="inline-flex items-center gap-1">
              <TravelModeIcon mode={m.id} /> {m.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
