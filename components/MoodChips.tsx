"use client";

// 무드 5종 다중선택 칩. (Step 4, AC-4)
import type { MoodId } from "@/types";

interface MoodOption {
  id: MoodId;
  labelKo: string;
  emoji: string;
}

/** 0001_init.sql moods 시드와 동일한 5종(표시 순서 유지). */
export const MOOD_OPTIONS: MoodOption[] = [
  { id: "quiet", labelKo: "조용한", emoji: "🤫" },
  { id: "aesthetic", labelKo: "감성있는", emoji: "🌸" },
  { id: "study", labelKo: "공부하기좋은", emoji: "📚" },
  { id: "nightview", labelKo: "야경좋은", emoji: "🌃" },
  { id: "value", labelKo: "가성비", emoji: "💰" },
];

export interface MoodChipsProps {
  selected: MoodId[];
  onChange: (next: MoodId[]) => void;
}

export default function MoodChips({ selected, onChange }: MoodChipsProps) {
  const toggle = (id: MoodId) => {
    onChange(
      selected.includes(id)
        ? selected.filter((m) => m !== id)
        : [...selected, id],
    );
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="무드 선택">
      {MOOD_OPTIONS.map((m) => {
        const active = selected.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(m.id)}
            className={
              "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all " +
              (active
                ? "border-brand-500 bg-brand-500 text-white shadow-soft"
                : "border-line bg-surface text-muted hover:border-brand-300 hover:text-ink")
            }
          >
            {m.emoji} {m.labelKo}
          </button>
        );
      })}
    </div>
  );
}
