"use client";

// [여행루트] Day의 방문지 목록 — 드래그 재정렬 + 투표/삭제. (V3)
//
// 드래그는 HTML5 Drag&Drop으로 구현한다(의존성 0).
//   모바일 터치에서는 HTML5 DnD가 동작하지 않으므로 ▲▼ 버튼을 함께 둔다.
//   이 버튼은 접근성(키보드 사용자)에도 필요하므로 모바일 대응만을 위한 군더더기가 아니다.
import { useState } from "react";
import { ArrowDown, ChevronDown, ChevronUp, GripVertical, House, MessageCircle, Star, ThumbsUp, X } from "lucide-react";
import TravelModeIcon from "./TravelModeIcon";
import type { ActorRef, Stop, TripMember, TripRole } from "@/types";
import type { RouteLeg } from "@/modules/trip/route";
import { formatDistance, formatDuration, travelModeSpec } from "@/modules/trip/travel";
import { sortStops } from "@/modules/trip/reorder";
import { dayColor } from "@/modules/map/tripMarkers";
import { can, denialReason } from "@/modules/party/permissions";
import { hasVoted, stopVoterText, voteCount } from "@/modules/party/votes";

export interface StopListProps {
  stops: Stop[];
  /**
   * 카드 사이에 끼울 구간 값(숙소→1, 1→2 …). 순서는 정렬된 방문지와 맞아야 한다.
   *
   * 여기서 계산하지 않고 **받는** 이유: 실제 이동시간은 Day당 1콜로 받아 와
   *   추정치를 덮는 값이라(V6-a), 그 합성은 Day 를 다 아는 편집기에서만 할 수 있다.
   *   목록은 받은 값을 그리기만 한다.
   */
  legs: readonly RouteLeg[];
  /** 번호 핀 색 기준이 되는 Day 번호. */
  dayIndex: number;
  /** 보는 사람의 권한. 버튼 노출·활성 여부가 여기서 갈린다. */
  role: TripRole;
  /**
   * 내 신원. 투표 버튼이 눌린 상태인지 판정하는 유일한 근거다. (V5-c)
   * null = 아직 참여 전 — 그 상태에서는 어떤 표도 내 것이 아니다.
   */
  me: ActorRef | null;
  /** 일행 — 투표자 이름을 붙이는 재료. 아직 못 불러왔으면 빈 배열. (V5-c) */
  members: readonly TripMember[];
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
  /**
   * 카드의 **이름 쪽**을 눌렀을 때 — 상세 시트를 연다. (V6-b)
   *
   * 카드 전체를 누르게 하지 않은 이유: 카드 안에는 이미 누를 것이 넷이다
   *   (투표·▲·▼·삭제). 전체를 버튼으로 만들면 그 넷을 누를 때마다 상세가 같이 열리거나,
   *   막으려고 stopPropagation 을 네 군데 뿌리게 된다. 이름 쪽만 버튼인 게 덜 깨진다.
   */
  onOpenDetail: (stopId: string) => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  restaurant: "맛집",
  cafe: "카페",
  activity: "놀거리",
  // 직접 검색으로 담았는데 우리 3분류에 안 맞는 곳(역·숙소 등). 틀린 분류를 붙이느니 이렇게 둔다.
  other: "그 외",
};

export default function StopList({
  stops,
  legs,
  dayIndex,
  role,
  me,
  members,
  showBase = true,
  baseLabel,
  highlightedStopId,
  onMove,
  onVote,
  onDelete,
  onHighlight,
  onOpenDetail,
}: StopListProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const sorted = sortStops(stops);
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
    <li className="mb-1 flex items-center gap-3 rounded-xl border border-ink/15 bg-ink px-3 py-2.5 text-paper">
      <span
        aria-hidden
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-paper/15 text-sm"
      >
        <House aria-hidden size={15} strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {baseLabel?.trim() || "숙소"}
        </p>
        <p className="text-xs text-paper/60">여기서 출발해요</p>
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
        // 투표는 사람 목록에서 계산한다 — 숫자·내투표여부를 따로 들지 않는다(votes.ts)
        const iVoted = hasVoted(stop.voters, me);
        const voterText = stopVoterText(stop, members, me);

        return (
          <li key={stop.id}>
            {/* 구간 안내: 숙소→1, 1→2 … */}
            {leg && (
              <div className="flex items-center gap-2 py-1 pl-5 text-xs text-muted">
                <ArrowDown aria-hidden size={12} strokeWidth={1.5} className="text-muted-soft" />
                <span>
                  {leg.fromStopId === null ? "숙소에서 " : ""}
                  <TravelModeIcon mode={leg.mode} size={12} className="mr-0.5 inline align-[-2px]" />
                  {travelModeSpec(leg.mode).label} {formatDuration(leg.minutes)}
                  <span className="text-muted-soft">
                    {" "}
                    · {formatDistance(leg.distanceM)}
                  </span>
                  {/* 추정치를 실측처럼 적지 않는다 — 어느 쪽인지 화면이 먼저 말한다.
                      실제 경로일 때는 아무 말도 붙이지 않는다(그게 기본이어야 하므로). */}
                  {leg.source === "estimate" && (
                    <span
                      className="text-muted-soft"
                      title="직선거리로 어림한 값입니다. 경로 키를 넣으면 실제 경로로 바뀝니다."
                    >
                      {" "}
                      · 추정
                    </span>
                  )}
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
                "flex items-center gap-2 rounded-xl border bg-surface p-3 transition sm:gap-3",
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

              {/* 이름 쪽 = 상세 시트를 여는 버튼. 텍스트 정렬을 왼쪽으로 못박는 이유는
                  button 의 기본값이 가운데라, 이름이 짧은 카드만 가운데로 튀기 때문이다. */}
              <button
                type="button"
                onClick={() => onOpenDetail(stop.id)}
                className="min-w-0 flex-1 cursor-pointer text-left"
                aria-label={`${stop.place.name ?? "이 장소"} 자세히 보기`}
              >
                <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  {/* 여행 만들기 달력에서 적은 시각 — 시간이 핵심 숫자라 이름 앞에 둔다 */}
                  {stop.visitTime && (
                    <span className="shrink-0 rounded-full bg-paper-soft px-1.5 py-px text-xs font-semibold tabular-nums text-ink-soft">
                      {stop.visitTime}
                    </span>
                  )}
                  <span className="truncate">{stop.place.name ?? "이름 없는 장소"}</span>
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                  <span>{CATEGORY_LABEL[stop.place.category] ?? "장소"}</span>
                  {stop.place.rating != null && (
                    <span className="inline-flex items-center gap-0.5 text-amber-600"><Star aria-hidden size={11} strokeWidth={1.75} className="fill-current" /> {stop.place.rating}</span>
                  )}
                </p>
                {stop.note && (
                  <p className="mt-1 truncate text-xs text-muted-soft">
                    <MessageCircle aria-hidden size={11} strokeWidth={1.75} className="mr-1 inline align-[-1px]" />{stop.note}
                  </p>
                )}
                {/* 누가 눌렀는지. (V5-c)
                    숫자 옆이 아니라 **이름 아래**에 두는 이유: 투표 버튼은 폰에서 오른쪽
                    끝에 붙어 있어 이름을 넣으면 카드가 가로로 터진다. 여기에 두면
                    긴 이름도 truncate 로 한 줄에 들어간다.
                    아무도 안 눌렀으면 줄 자체가 없다 — "0명"은 적을 가치가 없다. */}
                {voterText && (
                  <p className="mt-1 truncate text-xs text-brand-700">
                    <ThumbsUp aria-hidden size={11} strokeWidth={1.75} className="mr-1 inline align-[-1px]" />{voterText}
                  </p>
                )}
              </button>

              {/* 투표 — 보기 전용이면 숫자는 그대로 보여주되 누를 수 없다.
                  숨기지 않는 이유: 몇 명이 좋아하는지는 보기 전용도 알아야 한다. */}
              <button
                type="button"
                onClick={() => onVote(stop.id)}
                disabled={!canVote}
                title={voteWhyNot ?? undefined}
                aria-pressed={iVoted}
                // 투표자 이름을 읽어 주는 이유: 화면에서는 아래 줄에 적히지만,
                //   스크린리더는 버튼만 읽고 지나갈 수 있다.
                aria-label={`${stop.place.name ?? "이 장소"} 좋아요${
                  voterText ? ` — ${voterText}` : ""
                }`}
                className={[
                  "flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition sm:px-2.5 sm:py-1",
                  iVoted
                    ? "bg-brand-600 text-white"
                    : "bg-paper-soft text-muted",
                  canVote
                    ? "hover:bg-brand-50 hover:text-brand-700"
                    : "cursor-not-allowed opacity-60",
                  iVoted && !canVote ? "opacity-80" : "",
                ].join(" ")}
              >
                <ThumbsUp aria-hidden size={13} strokeWidth={1.75} /> {voteCount(stop.voters)}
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
                    <ChevronUp aria-hidden size={16} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sorted.length - 1}
                    onClick={() => onMove(stop.id, idx + 1)}
                    aria-label="아래로 이동"
                    className="px-2 py-0.5 text-xs text-muted-soft hover:text-ink disabled:opacity-25 sm:px-1 sm:py-0"
                  >
                    <ChevronDown aria-hidden size={16} strokeWidth={1.75} />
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
                  <X aria-hidden size={16} strokeWidth={1.75} />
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
                  <GripVertical aria-hidden size={16} strokeWidth={1.5} />
                </span>
              ) : (
                // 자리를 비워 두면 카드 폭이 권한에 따라 들쭉날쭉해진다 — 같은 폭을 유지한다
                <span
                  aria-hidden
                  className="hidden shrink-0 select-none px-1 text-transparent sm:inline"
                  title={reorderWhyNot ?? undefined}
                >
                  <GripVertical aria-hidden size={16} strokeWidth={1.5} />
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
