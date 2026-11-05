"use client";

// 장소 카드: 썸네일/평점/영업시간/무드배지/구글지도 링크 + 재추천. (Step 5, AC-5/AC-10/AC-11)
import { useState } from "react";
import type { Category, CourseSlot } from "@/types";
import { CATEGORY_MARKER } from "@/modules/map/markers";
import { confidenceBandLabel, toConfidenceBand } from "@/modules/mood/labels";
import { photoProxyPath } from "@/modules/recommendation/photo";
import FeedbackButton from "./FeedbackButton";

const BAND_STYLE = {
  high: "bg-emerald-50 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300",
  mid: "bg-amber-50 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300",
  low: "bg-paper-soft text-muted",
} as const;

// 카테고리별 썸네일 그라데이션(사진 연동 전 시각 자리 — 모던 미니멀 톤).
const THUMB_GRADIENT: Record<Category, string> = {
  restaurant: "bg-gradient-to-br from-orange-100 via-rose-100 to-paper-soft",
  cafe: "bg-gradient-to-br from-brand-100 via-indigo-50 to-paper-soft",
  activity: "bg-gradient-to-br from-violet-100 via-brand-50 to-paper-soft",
  other: "bg-gradient-to-br from-slate-100 via-paper-soft to-paper-soft",
};

export interface PlaceCardProps {
  slot: CourseSlot;
  highlighted?: boolean;
  courseId?: string;
  readOnly?: boolean;
  /** 이 슬롯의 재추천 후보가 소진됨(안내 표시). */
  exhausted?: boolean;
  onHover?: (placeId: string | null) => void;
  onSwap?: (slotOrder: 0 | 1 | 2) => void;
}

export default function PlaceCard({
  slot,
  highlighted,
  courseId,
  readOnly,
  exhausted,
  onHover,
  onSwap,
}: PlaceCardProps) {
  const { place } = slot;
  const meta = CATEGORY_MARKER[slot.category];
  const band = toConfidenceBand(slot.moodScore ?? 0);
  const pct = Math.max(0, Math.round((slot.moodScore ?? 0) * 100));
  const [photoFailed, setPhotoFailed] = useState(false);
  const showPhoto = Boolean(place.photoName) && !photoFailed;

  return (
    <div
      onMouseEnter={() => onHover?.(place.placeId)}
      onMouseLeave={() => onHover?.(null)}
      className={
        "group overflow-hidden rounded-2xl border bg-surface transition-all " +
        (highlighted
          ? "border-brand-400 shadow-lift"
          : "border-line shadow-soft hover:border-brand-200")
      }
    >
      {/* 썸네일 영역: 실사진(프록시) → 실패/없음 시 카테고리 그라데이션 폴백 */}
      <div
        className={
          "relative flex h-28 items-center justify-center overflow-hidden " +
          THUMB_GRADIENT[slot.category]
        }
      >
        {showPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element -- 내부 프록시 경로(최적화 불필요)
          <img
            src={photoProxyPath(place.photoName!, 800)}
            alt={place.name ?? meta.labelKo}
            loading="lazy"
            onError={() => setPhotoFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-3xl opacity-80" aria-hidden>
            {meta.emoji}
          </span>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-surface/85 px-2 py-0.5 text-[11px] font-semibold text-ink-soft shadow-soft backdrop-blur-sm">
          {meta.labelKo}
        </span>
      </div>

      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-semibold leading-snug tracking-tightish text-ink">
            {place.name ?? "이름 없음"}
          </h3>
          {place.rating !== undefined && (
            <span className="shrink-0 text-sm font-medium tabular-nums text-ink">
              <span className="text-amber-500">★</span> {place.rating.toFixed(1)}
              {place.userRatingCount !== undefined && (
                <span className="font-normal text-muted-soft">
                  {" "}
                  ({place.userRatingCount})
                </span>
              )}
            </span>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span
            className={"rounded-full px-2 py-0.5 font-medium " + BAND_STYLE[band]}
          >
            {confidenceBandLabel(band)} · {pct}%
          </span>
          {place.priceLevel !== undefined && place.priceLevel > 0 && (
            <span className="text-muted">{"₩".repeat(place.priceLevel)}</span>
          )}
        </div>

        {place.openingHours?.[0] && (
          <p className="mt-1.5 text-xs text-muted">{place.openingHours[0]}</p>
        )}

        <div className="mt-3 flex items-center gap-2">
          {!readOnly && (
            <button
              type="button"
              onClick={() => onSwap?.(slot.slotOrder)}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-brand-300 hover:text-brand-600"
            >
              <span aria-hidden>🔄</span> 재추천
            </button>
          )}
          {!readOnly && exhausted && (
            <span className="text-xs text-muted-soft">
              이 조건에선 더 보여드릴 곳이 없어요
            </span>
          )}
          {place.googleMapsUri && (
            <a
              href={place.googleMapsUri}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-brand-600 hover:text-brand-700 hover:underline"
            >
              구글지도에서 열기 ↗
            </a>
          )}
        </div>

        <div className="mt-3 border-t border-line-soft pt-2.5">
          <FeedbackButton placeId={place.placeId} courseId={courseId} />
        </div>
      </div>
    </div>
  );
}
