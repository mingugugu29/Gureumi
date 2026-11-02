"use client";

// [여행루트] Day의 방문지 목록 — 드래그 재정렬 + 투표/삭제. (V3)
//
// 드래그는 HTML5 Drag&Drop으로 구현한다(의존성 0).
//   모바일 터치에서는 HTML5 DnD가 동작하지 않으므로 ▲▼ 버튼을 함께 둔다.
//   이 버튼은 접근성(키보드 사용자)에도 필요하므로 모바일 대응만을 위한 군더더기가 아니다.
import { useState } from "react";
import type { LatLng, Stop, TripRole } from "@/types";
import { routeLegs } from "@/modules/trip/route";
import { sortStops } from "@/modules/trip/reorder";
import { dayColor } from "@/modules/map/tripMarkers";
import { can, denialReason } from "@/modules/party/permissions";

export interface StopListProps {
  base: LatLng;
  stops: Stop[];
  /** 번호 핀 색 기준이 되는 Day 번호. */
  dayIndex: number;
  /** 보는 사람의 권한. 버튼 노출·활성 여부가 여기서 갈린다. */
  role: TripRole;
  /** 목록 맨 위에 숙소 줄을 보여줄지. 전체 보기에서는 Day마다 반복하지 않는다. */
  showBase?: boolean;
  /** 숙소 표시 이름(없으면 "숙소"). */
  baseLabel?: string;
  highlightedStopId: string | null;
  /** toIndex는 이동 후 최종 위치(0-based). */
  onMove: (stopId: string, toIndex: number) => void;
  onVote: (stopId: string) => void;
  onDelete: (stopId: string) => void;
  onHighlight: (stopId: string | null) => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  restaurant: "맛집",
  cafe: "카페",
  activity: "놀거리",
  // 직접 검색으로 담았는데 우리 3분류에 안 맞는 곳(역·숙소 등). 틀린 분류를 붙이느니 이렇게 둔다.
  other: "그 외",
};

export default function StopList({
  base,
  stops,
  dayIndex,
  role,
  showBase = true,
  baseLabel,
  highlightedStopId,
  onMove,
  onVote,
  onDelete,
  onHighlight,
}: StopListProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const sorted = sortStops(stops);
  const legs = routeLegs(stops, base);
  const color = dayColor(dayIndex);

  // 권한 판정은 modules/party/permissions 한 곳에서만 한다.
  //   화면에서 숨기는 것과 서버가 거부하는 것이 어긋나지 않게 하기 위함(기획서 §7-1).
  const canVote = can(role, "stop:vote");
  const canReorder = can(role, "stop:reorder");
  const canDelete = can(role, "stop:delete");
  const voteWhyNot = denialReason(role, "stop:vote");
  const reorderWhyNot = denialReason(role, "stop:reorder");

  /** 지도의 숙소 마커와 같은 모양을 목록에서도 한 번 더 보여준다. */
  const baseRow = showBase ? (
    <li className="mb-1 flex items-center gap-3 rounded-xl border border-ink/15 bg-ink px-3 py-2.5 text-white">
      <span
        aria-hidden
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm"
      >
        🏠
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {baseLabel?.trim() || "숙소"}
        </p>
        <p className="text-xs text-white/60">여기서 출발해요</p>
      </div>
    </li>
  ) : null;

  if (sorted.length === 0) {
    return (
      <ol>
        {baseRow}
        <li className="rounded-2xl border border-dashed border-line bg-paper-soft p-8 text-center">
          <p className="text-sm font-medium text-ink-soft">아직 담은 곳이 없어요</p>
          <p className="mt-1 text-xs text-muted">
            아래에서 추천을 받거나 직접 검색해 추가해 보세요.
          </p>
        </li>
      </ol>
    );
  }

  function handleDrop(toIndex: number) {
    // 권한이 없으면 드래그 자체가 시작되지 않지만(draggable=false), 브라우저·확장이
    //   드롭을 흘려보내는 경우가 있어 여기서 한 번 더 막는다.
    if (draggingId && canReorder) onMove(draggingId, toIndex);
    setDraggingId(null);
    setOverIndex(null);
  }

  return (
    <ol className="space-y-1">
      {baseRow}
      {sorted.map((stop, idx) => {
        const leg = legs[idx];
        const isDragging = stop.id === draggingId;
        const isHighlighted = stop.id === highlightedStopId;

        return (
          <li key={stop.id}>
            {/* 구간 안내: 숙소→1, 1→2 … */}
            {leg && (
              <div className="flex items-center gap-2 py-1 pl-5 text-xs text-muted">
                <span className="text-muted-soft">↓</span>
                <span>
                  {leg.fromStopId === null ? "숙소에서 " : ""}
                  도보 약 {leg.walkMinutes}분
                  <span className="text-muted-soft"> · {leg.distanceM}m</span>
                </span>
              </div>
            )}

            {/* 드롭 위치 표시선 */}
            {overIndex === idx && draggingId && (
              <div className="my-1 h-0.5 rounded bg-brand-500" />
            )}

            <div
              draggable={canReorder}
              onDragStart={() => canReorder && setDraggingId(stop.id)}
              onDragEnd={() => {
                setDraggingId(null);
                setOverIndex(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOverIndex(idx);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(idx);
              }}
              onMouseEnter={() => onHighlight(stop.id)}
              onMouseLeave={() => onHighlight(null)}
              className={[
                "flex items-center gap-2 rounded-xl border bg-white p-3 transition sm:gap-3",
                isDragging ? "opacity-40" : "",
                isHighlighted
                  ? "border-brand-400 shadow-lift"
                  : "border-line shadow-soft",
              ].join(" ")}
            >
              {/* 순서 번호 — 지도 핀의 숫자·색과 같다 */}
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                style={{
                  background: isHighlighted ? color.dark : color.base,
                }}
              >
                {idx + 1}
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">
                  {stop.place.name ?? "이름 없는 장소"}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                  <span>{CATEGORY_LABEL[stop.place.category] ?? "장소"}</span>
                  {stop.place.rating != null && (
                    <span className="text-amber-600">★ {stop.place.rating}</span>
                  )}
                </p>
                {stop.note && (
                  <p className="mt-1 truncate text-xs text-muted-soft">
                    💬 {stop.note}
                  </p>
                )}
              </div>

              {/* 투표 — 보기 전용이면 숫자는 그대로 보여주되 누를 수 없다.
                  숨기지 않는 이유: 몇 명이 좋아하는지는 보기 전용도 알아야 한다. */}
              <button
                type="button"
                onClick={() => onVote(stop.id)}
                disabled={!canVote}
                title={voteWhyNot ?? undefined}
                aria-pressed={stop.votedByMe}
                aria-label={`${stop.place.name ?? "이 장소"} 좋아요`}
                className={[
                  "flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition sm:px-2.5 sm:py-1",
                  stop.votedByMe
                    ? "bg-brand-600 text-white"
                    : "bg-paper-soft text-muted",
                  canVote
                    ? "hover:bg-brand-50 hover:text-brand-700"
                    : "cursor-not-allowed opacity-60",
                  stop.votedByMe && !canVote ? "opacity-80" : "",
                ].join(" ")}
              >
                👍 {stop.voteCount}
              </button>

              {/* 순서 이동(모바일·키보드용) — 권한 없으면 아예 자리를 비운다 */}
              {canReorder && (
                <div className="flex shrink-0 flex-col">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMove(stop.id, idx - 1)}
                    aria-label="위로 이동"
                    className="px-2 py-0.5 text-xs text-muted-soft hover:text-ink disabled:opacity-25 sm:px-1 sm:py-0"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    disabled={idx === sorted.length - 1}
                    onClick={() => onMove(stop.id, idx + 1)}
                    aria-label="아래로 이동"
                    className="px-2 py-0.5 text-xs text-muted-soft hover:text-ink disabled:opacity-25 sm:px-1 sm:py-0"
                  >
                    ▼
                  </button>
                </div>
              )}

              {/* 삭제는 주최자만 — 기획서 §7-1 */}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(stop.id)}
                  aria-label="삭제"
                  className="shrink-0 p-2 text-sm text-muted-soft hover:text-red-500 sm:p-1"
                >
                  ✕
                </button>
              )}

              {/* 드래그 손잡이 */}
              {canReorder ? (
                <span
                  aria-hidden
                  // 폰에서는 숨긴다 — 터치에서 HTML5 드래그는 동작하지 않아서
                  //   손잡이를 보여주면 "눌러도 안 되는 것"이 하나 생길 뿐이다.
                  //   순서 변경은 ▲▼ 버튼이 맡는다(원래 접근성용으로 둔 것).
                  className="hidden shrink-0 cursor-grab select-none px-1 text-muted-soft active:cursor-grabbing sm:inline"
                  title="끌어서 순서 변경"
                >
                  ⋮⋮
                </span>
              ) : (
                // 자리를 비워 두면 카드 폭이 권한에 따라 들쭉날쭉해진다 — 같은 폭을 유지한다
                <span
                  aria-hidden
                  className="hidden shrink-0 select-none px-1 text-transparent sm:inline"
                  title={reorderWhyNot ?? undefined}
                >
                  ⋮⋮
                </span>
              )}
            </div>
          </li>
        );
      })}

      {/* 맨 끝으로 떨구는 영역 */}
      {draggingId && (
        <li
          onDragOver={(e) => {
            e.preventDefault();
            setOverIndex(sorted.length);
          }}
          onDrop={(e) => {
            e.preventDefault();
            handleDrop(sorted.length);
          }}
          className={[
            "mt-1 rounded-xl border border-dashed p-3 text-center text-xs",
            overIndex === sorted.length
              ? "border-brand-500 text-brand-700"
              : "border-line text-muted-soft",
          ].join(" ")}
        >
          여기로 옮기면 맨 마지막
        </li>
      )}
    </ol>
  );
}
