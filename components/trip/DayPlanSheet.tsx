"use client";

// [여행루트] 그날 일정 팝업 — "시간 + 장소"를 적어 두면 일정표 Day 에 시간 순서대로 담긴다. (2026-11-16 오너)
// 장소는 여행지 검색과 같은 Google 자동완성(AddressSearch)으로 고른다 — 좌표가 있어야 지도·동선에 올라간다.
//
// 배치(미리보기 QA 반영): 장소 검색을 **맨 위**에 둔다. Google 추천 목록이 아래로 펼쳐지는데,
//   시트 전체에 overflow 를 걸면 목록이 잘리고, 아래 버튼이 목록 위에 그려졌다.
//   그래서 시트는 넘침을 자르지 않고, 적어 둔 일정 목록만 따로 스크롤한다.
import { useEffect, useRef, useState } from "react";
import { Clock, MapPin, Plus, X } from "lucide-react";
import AddressSearch from "@/components/AddressSearch";
import type { PlaceSelection } from "@/modules/location/geocode";
import { isValidTime, sortPlans, suggestNextTime, type DraftPlan } from "@/modules/trip/draftPlans";
import { weekdayKo } from "@/modules/trip/calendar";

export interface DayPlanSheetProps {
  date: string;
  dayIndex: number;
  /** 모든 날의 계획(이 날 것만 골라 보여 준다) */
  plans: readonly DraftPlan[];
  onAdd: (time: string, place: PlaceSelection) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

export default function DayPlanSheet({ date, dayIndex, plans, onAdd, onRemove, onClose }: DayPlanSheetProps) {
  const mine = sortPlans(plans.filter((p) => p.date === date));
  const [time, setTime] = useState(() => suggestNextTime(plans, date));
  const [place, setPlace] = useState<PlaceSelection | null>(null);
  /** 장소를 추가하면 검색칸을 새로 만든다(Google 위젯은 값을 지우는 공식 방법이 없어 key 로 다시 붙인다) */
  const [searchKey, setSearchKey] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [, m, d] = date.split("-");

  // 열리면 대화상자로 포커스, Esc 로 닫기 — 키보드·화면 읽기 사용자가 뒤 화면에 남지 않게(Codex 검증)
  //   onClose 는 부모가 렌더마다 새로 만들 수 있다 → ref 로 들고 effect 는 **처음 한 번만**.
  //   의존성에 넣으면 렌더마다 포커스를 대화상자로 다시 뺏어 와 입력 중인 칸에서 커서가 빠진다.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function add() {
    if (!place || !isValidTime(time)) return;
    onAdd(time, place);
    setPlace(null);
    setSearchKey((k) => k + 1);
    // 방금 넣은 것까지 보고 다음 시간 제안
    const [h, mm] = time.split(":").map(Number);
    setTime(`${String(Math.min(h + 2, 21)).padStart(2, "0")}:${String(mm).padStart(2, "0")}`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-plan-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-t-3xl glass-sheet p-5 pb-safe outline-none lg:max-w-md lg:rounded-3xl lg:pb-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="day-plan-title" className="text-lg font-semibold text-ink">
              Day{dayIndex} · {Number(m)}/{Number(d)} ({weekdayKo(date)})
            </h2>
            <p className="mt-0.5 text-xs text-muted">시간과 장소를 적으면 일정표에 시간 순서대로 들어가요</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft"
          >
            <X aria-hidden size={18} strokeWidth={1.75} />
          </button>
        </div>

        {/* 새로 적기 — 장소 먼저(추천 목록이 아래 빈 곳으로 펼쳐지게), 그다음 시간 */}
        <div className="mt-4 space-y-3">
          <div className="flex items-start gap-2">
            <span className="mt-3.5 inline-flex w-14 shrink-0 items-center gap-1 text-xs font-medium text-muted">
              <MapPin aria-hidden size={13} strokeWidth={1.75} /> 장소
            </span>
            <div className="min-w-0 flex-1">
              <AddressSearch
                key={searchKey}
                label=""
                hint={place ? `고른 곳: ${place.displayName ?? place.formattedAddress}` : "가게·관광지 이름으로 찾아요"}
                onSelect={setPlace}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="day-plan-time" className="inline-flex w-14 shrink-0 items-center gap-1 text-xs font-medium text-muted">
              <Clock aria-hidden size={13} strokeWidth={1.75} /> 시간
            </label>
            <input
              id="day-plan-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="glass-card min-w-0 flex-1 px-4 py-2.5 text-sm tabular-nums text-ink outline-none"
            />
            <button
              type="button"
              onClick={add}
              disabled={!place || !isValidTime(time)}
              className="btn-glass shrink-0 px-4 py-2.5 text-sm"
            >
              <Plus aria-hidden size={16} strokeWidth={1.75} /> 추가
            </button>
          </div>
        </div>

        {/* 적어 둔 일정 — 여기만 스크롤 */}
        {mine.length > 0 ? (
          <ol className="mt-4 max-h-[38vh] space-y-1.5 overflow-y-auto">
            {mine.map((p) => (
              <li key={p.id} className="glass-card flex items-center gap-3 px-3 py-2.5">
                <span className="w-12 shrink-0 text-sm font-semibold tabular-nums text-ink">{p.time}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-ink">
                  {p.place.displayName || p.place.formattedAddress}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(p.id)}
                  aria-label={`${p.time} ${p.place.displayName ?? "일정"} 지우기`}
                  className="shrink-0 p-1 text-muted-soft hover:text-status-up"
                >
                  <X aria-hidden size={16} strokeWidth={1.75} />
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
            아직 적은 일정이 없어요
          </p>
        )}

        <button type="button" onClick={onClose} className="btn-solid mt-4 w-full px-4 py-2.5 text-sm">
          완료
        </button>
      </div>
    </div>
  );
}
