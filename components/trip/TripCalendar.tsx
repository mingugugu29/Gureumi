"use client";

// [여행루트] 여행 만들기 달력 — 기간을 달력에서 바로 고르고, 고른 날을 누르면 그날 일정 팝업. (2026-11-16 오너)
//
// 두 단계: ① 기간이 다 정해지기 전에는 탭 = 시작일/종료일 고르기 ② 정해진 뒤에는 기간 안의 날 탭 = 일정 팝업.
//   기간을 바꾸려면 "기간 다시 고르기" — 일정 팝업을 열려다 실수로 기간이 바뀌지 않게 두 동작을 나눴다.
// 지난 날은 고를 수 없다(이미 지난 여행을 새로 만들 일은 없다). 계산은 modules/trip/calendar.ts.
import { useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { addMonths, inRange, monthGrid, pickRange, type DateRange } from "@/modules/trip/calendar";

export interface TripCalendarProps {
  range: DateRange;
  onRangeChange: (range: DateRange) => void;
  /** 기간이 다 정해진 뒤 기간 안의 날을 누르면 */
  onOpenDay: (iso: string) => void;
  /** 날짜별 적어 둔 일정 수(점으로 표시) */
  planCount: (iso: string) => number;
  /** 오늘(YYYY-MM-DD) — 이보다 앞은 고를 수 없다 */
  today: string;
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

export default function TripCalendar({ range, onRangeChange, onOpenDay, planCount, today }: TripCalendarProps) {
  const anchor = range.start || today;
  const [view, setView] = useState(() => {
    const [y, m] = anchor.split("-").map(Number);
    return { year: y, month0: m - 1 };
  });
  const complete = Boolean(range.start && range.end);
  const weeks = monthGrid(view.year, view.month0);

  function handleTap(iso: string) {
    if (complete) {
      if (inRange(iso, range)) onOpenDay(iso);
      return;
    }
    onRangeChange(pickRange(range, iso));
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="이전 달"
          onClick={() => setView(addMonths(view.year, view.month0, -1))}
          className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-paper-soft hover:text-ink"
        >
          <ChevronLeft aria-hidden size={18} strokeWidth={1.75} />
        </button>
        <p className="text-sm font-semibold tabular-nums text-ink" aria-live="polite">
          {view.year}년 {view.month0 + 1}월
        </p>
        <button
          type="button"
          aria-label="다음 달"
          onClick={() => setView(addMonths(view.year, view.month0, 1))}
          className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-paper-soft hover:text-ink"
        >
          <ChevronRight aria-hidden size={18} strokeWidth={1.75} />
        </button>
      </div>

      {/* 안내는 달력 **위**에 — 폰에서는 아래쪽이 따라붙는 "다음" 버튼 띠에 가린다(2026-11-16 좁은 화면 QA) */}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted">
        <span aria-live="polite">
          {!range.start
            ? "출발하는 날을 눌러 주세요"
            : !range.end
              ? "돌아오는 날을 눌러 주세요 (같은 날이면 당일치기)"
              : "날짜를 누르면 그날 시간·장소를 적을 수 있어요"}
        </span>
        {range.start && (
          <button
            type="button"
            onClick={() => onRangeChange({ start: "", end: "" })}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-muted hover:text-ink"
          >
            <RotateCcw aria-hidden size={12} strokeWidth={1.75} /> 기간 다시 고르기
          </button>
        )}
      </div>

      <div role="grid" aria-label="여행 날짜 달력" className="mt-2">
        <div role="row" className="grid grid-cols-7 text-center text-[11px] font-medium text-muted-soft">
          {WEEK.map((w, i) => (
            <span key={w} role="columnheader" className={i === 0 ? "text-status-up/80" : undefined}>
              {w}
            </span>
          ))}
        </div>
        {weeks.map((week, wi) => (
          <div role="row" key={wi} className="mt-1 grid grid-cols-7">
            {week.map((cell) => {
              const past = cell.iso < today;
              const isStart = cell.iso === range.start;
              const isEnd = cell.iso === range.end;
              const within = inRange(cell.iso, range);
              const count = planCount(cell.iso);
              const disabled = past || !cell.inMonth || (complete && !within);
              return (
                <div
                  role="gridcell"
                  key={cell.iso}
                  className={[
                    "flex justify-center py-0.5",
                    // 기간을 이어 보이게 칸 배경을 깐다(시작·끝은 반쪽만)
                    within && range.end && cell.inMonth ? "bg-brand-500/10" : "",
                    isStart && range.end ? "rounded-l-full" : "",
                    isEnd ? "rounded-r-full" : "",
                  ].join(" ")}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleTap(cell.iso)}
                    aria-pressed={isStart || isEnd}
                    aria-label={`${cell.iso}${count ? ` · 일정 ${count}개` : ""}`}
                    className={[
                      "relative grid h-10 w-10 place-items-center rounded-full text-sm tabular-nums transition",
                      !cell.inMonth ? "invisible" : "",
                      isStart || isEnd
                        ? "bg-ink font-semibold text-paper"
                        : within
                          ? "font-medium text-ink hover:bg-surface"
                          : "text-ink hover:bg-paper-soft",
                      past ? "text-muted-soft opacity-40" : "",
                      complete && !within && !past ? "opacity-40" : "",
                    ].join(" ")}
                  >
                    {cell.day}
                    {count > 0 && (
                      <span
                        aria-hidden
                        className={[
                          "absolute bottom-1 h-1 w-1 rounded-full",
                          isStart || isEnd ? "bg-paper" : "bg-brand-500",
                        ].join(" ")}
                      />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

    </div>
  );
}
