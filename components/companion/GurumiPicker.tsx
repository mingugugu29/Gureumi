"use client";

// [동행] 내 구르미 고르기 — 모양 4 × 색 8. 누르는 즉시 저장한다. (2026-11-13)
import { GURUMI_COLORS, GURUMI_SHAPES, type GurumiStyle } from "@/modules/companion/gurumiStyle";
import GurumiAvatar from "./GurumiAvatar";

export interface GurumiPickerProps {
  value: GurumiStyle;
  busy?: boolean;
  onChange: (next: GurumiStyle) => void;
}

export default function GurumiPicker({ value, busy = false, onChange }: GurumiPickerProps) {
  return (
    <div className="mt-2 space-y-3">
      <fieldset>
        <legend className="text-xs font-medium text-muted">모양</legend>
        <div className="mt-1 grid grid-cols-4 gap-2">
          {GURUMI_SHAPES.map((shape) => {
            const on = shape.id === value.shape;
            return (
              <button
                key={shape.id}
                type="button"
                disabled={busy}
                aria-pressed={on}
                onClick={() => onChange({ ...value, shape: shape.id })}
                className={`flex flex-col items-center rounded-xl border px-1 py-2 transition disabled:opacity-60 ${on ? "border-brand-400 bg-brand-50" : "border-line bg-surface hover:border-brand-300"}`}
              >
                <GurumiAvatar style={{ shape: shape.id, color: value.color }} className="h-10 w-10" />
                <span className="mt-1 text-[11px] text-ink">{shape.name}</span>
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-xs font-medium text-muted">색</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {GURUMI_COLORS.map((color) => {
            const on = color.id === value.color;
            return (
              <button
                key={color.id}
                type="button"
                disabled={busy}
                aria-pressed={on}
                aria-label={color.name}
                title={color.name}
                onClick={() => onChange({ ...value, color: color.id })}
                className={`h-8 w-8 rounded-full border-2 transition disabled:opacity-60 ${on ? "border-ink scale-110" : "border-transparent hover:scale-105"}`}
                style={{ background: `linear-gradient(180deg, ${color.stops[0]}, ${color.stops[2]})` }}
              />
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
