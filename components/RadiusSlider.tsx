"use client";

// 반경 1~5km 슬라이더. (Step 2, AC-3)
import { MAX_RADIUS_M, MIN_RADIUS_M } from "@/modules/location/radius";

export interface RadiusSliderProps {
  valueM: number;
  onChange: (m: number) => void;
}

export default function RadiusSlider({ valueM, onChange }: RadiusSliderProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor="radius" className="text-xs font-medium tracking-tightish text-muted">
          검색 반경
        </label>
        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-600">
          {(valueM / 1000).toFixed(1)} km
        </span>
      </div>
      <input
        id="radius"
        type="range"
        min={MIN_RADIUS_M}
        max={MAX_RADIUS_M}
        step={500}
        value={valueM}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer accent-brand-500"
      />
      <div className="flex justify-between text-[11px] text-muted-soft">
        <span>1km</span>
        <span>5km</span>
      </div>
    </div>
  );
}
