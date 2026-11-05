"use client";

// [여행루트] Day 탭 + 전체 보기. (V3 / V3-c)
import type { Day, DayWeather } from "@/types";
import { dayColor } from "@/modules/map/tripMarkers";
import WeatherBadge from "./WeatherBadge";

/** 전체 보기를 가리키는 선택값. */
export const ALL_DAYS = "ALL" as const;
export type DaySelection = string | typeof ALL_DAYS;

export interface DayTabsProps {
  days: Day[];
  selection: DaySelection;
  onSelect: (selection: DaySelection) => void;
  /** 날짜 → 날씨. 없으면 날씨 표시를 생략한다. */
  weatherByDate?: Map<string, DayWeather>;
}

/** `2026-11-07` → `11/7 (토)` */
export function formatDate(date: string | null): string | null {
  if (!date) return null;
  const [y, m, d] = date.split("-").map(Number);
  const weekday = ["일", "월", "화", "수", "목", "금", "토"][
    new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  ];
  return `${m}/${d} (${weekday})`;
}

export default function DayTabs({
  days,
  selection,
  onSelect,
  weatherByDate,
}: DayTabsProps) {
  // 하루짜리 여행(데이트)에는 탭도 전체보기도 의미가 없다
  if (days.length <= 1) return null;

  const totalStops = days.reduce((sum, d) => sum + d.stops.length, 0);

  return (
    <div
      role="tablist"
      aria-label="일자 선택"
      // 폰에서는 탭이 가로로 넘친다. 스크롤바는 감추고(no-scrollbar) 대신 좌우 여백을
      //   헐어 화면 끝까지 흘려보낸다(-mx-4 px-4) — 탭이 가장자리에서 잘려 보이는 것이
      //   "옆으로 더 있다"는 신호가 된다. 넓은 화면(sm↑)에서는 원래 여백으로 돌아간다.
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:px-0"
    >
      <button
        role="tab"
        aria-selected={selection === ALL_DAYS}
        onClick={() => onSelect(ALL_DAYS)}
        className={[
          "shrink-0 rounded-full border px-4 py-2 text-sm transition",
          selection === ALL_DAYS
            ? "border-ink bg-ink text-paper"
            : "border-line bg-surface text-muted hover:border-brand-300 hover:text-brand-700",
        ].join(" ")}
      >
        <span className="font-semibold">전체</span>
        <span
          className={
            selection === ALL_DAYS ? "ml-2 text-paper/70" : "ml-2 text-muted-soft"
          }
        >
          {totalStops}곳
        </span>
      </button>

      {days.map((day) => {
        const active = day.id === selection;
        const label = formatDate(day.date);
        const color = dayColor(day.dayIndex);
        return (
          <button
            key={day.id}
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(day.id)}
            className={[
              "flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition",
              active
                ? "border-ink bg-ink text-paper"
                : "border-line bg-surface text-muted hover:border-brand-300 hover:text-brand-700",
            ].join(" ")}
          >
            {/* 지도 핀 색과 같은 점 — 탭과 지도를 눈으로 잇는다 */}
            <span
              aria-hidden
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: color.base }}
            />
            <span className="font-semibold">Day{day.dayIndex}</span>
            {label && (
              <span className={active ? "text-paper/70" : "text-muted-soft"}>
                {label}
              </span>
            )}
            {day.date && (
              <WeatherBadge weather={weatherByDate?.get(day.date)} compact />
            )}
            <span className={active ? "text-paper/70" : "text-muted-soft"}>
              {day.stops.length}곳
            </span>
          </button>
        );
      })}
    </div>
  );
}
