"use client";

// [여행루트] 추천 받기 시트 — 🍚 밥 / ☕ 카페 / 🎡 놀거리 / 🎲 랜덤 + "이 Day 루트 추천". (v3-H, 2026-11-16)
//
// 고르기만 하고 계산·네트워크는 RouteEditor(→ modules/trip/recommend.ts)가 한다.
// 장소가 이미 있는 Day 에 루트 추천을 누르면 **시트 안에서** 한 번 더 묻는다(브라우저 confirm 금지 — Codex 0-4).
// 시트는 다른 시트들과 같은 이유로 PageShell 밖에 둔다(position:fixed).
import { useState } from "react";
import {
  Coffee,
  Dices,
  FerrisWheel,
  Loader2,
  Route,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from "lucide-react";
import { formatRadius, RADIUS_OPTIONS, type PickKind } from "@/modules/trip/recommend";
import type { TravelMode } from "@/modules/trip/travel";
import TravelModeIcon from "./TravelModeIcon";

/** 추천 시트의 이동 방식 이름 — 일정 토글(도보/차)과 같은 값, 추천에서는 오너가 고른 말로. */
const MODE_LABEL: Record<TravelMode, string> = { walk: "뚜벅이", drive: "자차" };

const KINDS: { kind: PickKind; label: string; hint: string; Icon: LucideIcon }[] = [
  { kind: "restaurant", label: "밥", hint: "평점 좋은 식당", Icon: UtensilsCrossed },
  { kind: "cafe", label: "카페", hint: "쉬어 갈 카페", Icon: Coffee },
  { kind: "activity", label: "놀거리", hint: "볼거리·공원·전시", Icon: FerrisWheel },
  { kind: "random", label: "랜덤", hint: "아무거나 하나", Icon: Dices },
];

export interface RecommendSheetProps {
  dayIndex: number;
  /** 이 Day 에 이미 담긴 장소 수 — 루트 추천이 바꿔 버릴 곳 */
  stopCount: number;
  busy: boolean;
  /** 샘플 후보·후보 없음 등 한 줄 안내 */
  notice: string | null;
  /** 이동 방식 — 일정의 이동수단(도보/차)과 같은 값이다. 바꾸면 일정 이동시간도 같이 바뀐다. */
  mode: TravelMode;
  /** 찾을 반경(m) — RADIUS_OPTIONS[mode] 중 하나 */
  radiusM: number;
  onModeChange: (mode: TravelMode) => void;
  onRadiusChange: (radiusM: number) => void;
  onPick: (kind: PickKind) => void;
  onAutoFill: () => void;
  onClose: () => void;
}

export default function RecommendSheet({
  dayIndex,
  stopCount,
  busy,
  notice,
  mode,
  radiusM,
  onModeChange,
  onRadiusChange,
  onPick,
  onAutoFill,
  onClose,
}: RecommendSheetProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recommend-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-t-3xl glass-sheet p-5 pb-safe lg:max-w-md lg:rounded-3xl lg:pb-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="recommend-title" className="text-lg font-semibold text-ink">
              Day{dayIndex} 추천 받기
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              마지막 장소(없으면 숙소)에서 {formatRadius(radiusM)} 안에서 찾아요
            </p>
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

        {/* 이동 방식 + 거리 — 고른 뒤 아래 버튼을 누른다. 찾는 중에는 못 바꾼다(결과가 어느 반경 것인지 헷갈린다) */}
        <div className="mt-4 space-y-2">
          <div role="group" aria-label="이동 방식" className="grid grid-cols-2 gap-1 rounded-full border border-line bg-surface p-0.5">
            {(Object.keys(MODE_LABEL) as TravelMode[]).map((m) => (
              <button
                key={m}
                type="button"
                disabled={busy}
                aria-pressed={mode === m}
                onClick={() => onModeChange(m)}
                className={[
                  "inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition disabled:opacity-50",
                  mode === m ? "bg-ink text-paper" : "text-muted hover:text-ink",
                ].join(" ")}
              >
                <TravelModeIcon mode={m} /> {MODE_LABEL[m]}
              </button>
            ))}
          </div>
          <div role="group" aria-label="찾을 거리" className="flex gap-1.5">
            {RADIUS_OPTIONS[mode].map((r) => (
              <button
                key={r}
                type="button"
                disabled={busy}
                aria-pressed={radiusM === r}
                onClick={() => onRadiusChange(r)}
                className={[
                  "min-h-[40px] flex-1 rounded-full border px-2 text-xs font-medium tabular-nums transition disabled:opacity-50",
                  radiusM === r ? "border-ink bg-ink text-paper" : "border-line bg-surface text-ink hover:bg-paper",
                ].join(" ")}
              >
                {formatRadius(r)}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-soft">일정의 이동시간도 {MODE_LABEL[mode]} 기준으로 계산해요</p>
        </div>

        {/* 한 곳 고르기 */}
        <div className="mt-3 grid grid-cols-4 gap-2">
          {KINDS.map(({ kind, label, hint, Icon }) => (
            <button
              key={kind}
              type="button"
              disabled={busy}
              onClick={() => onPick(kind)}
              aria-label={`${label} 하나 추천 — ${hint}`}
              className="glass-card flex flex-col items-center gap-1.5 px-2 py-3 text-ink transition active:scale-[0.97] disabled:opacity-50"
            >
              <Icon aria-hidden size={22} strokeWidth={1.5} />
              <span className="text-sm font-medium">{label}</span>
            </button>
          ))}
        </div>

        {/* 루트 통째로 */}
        <div className="glass-card mt-3 p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper">
              <Route aria-hidden size={18} strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">이 Day 루트 추천</p>
              <p className="mt-0.5 text-xs text-muted">
                밥 → 놀거리 → 카페 → 놀거리 → 밥 순서로, 가까운 곳끼리 이어서 채워요
              </p>
            </div>
          </div>

          {confirming ? (
            <div className="mt-3 rounded-xl bg-paper-soft p-3">
              <p className="text-xs text-ink">
                지금 담긴 <strong>{stopCount}곳</strong>을 추천 루트로 바꿀까요? 바꾼 뒤 한 번 되돌릴 수 있어요.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="btn-glass flex-1 px-3 py-2 text-xs"
                >
                  그대로 둘게요
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onAutoFill}
                  className="btn-solid flex-1 px-3 py-2 text-xs"
                >
                  바꾸기
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => (stopCount > 0 ? setConfirming(true) : onAutoFill())}
              className="btn-solid mt-3 w-full px-4 py-2.5 text-sm"
            >
              {busy ? (
                <Loader2 aria-hidden size={16} strokeWidth={1.75} className="animate-spin" />
              ) : null}
              {busy ? "찾는 중" : stopCount > 0 ? "루트 추천으로 바꾸기" : "루트 추천으로 채우기"}
            </button>
          )}
        </div>

        {notice && (
          <p role="status" className="mt-3 text-center text-xs text-muted">
            {notice}
          </p>
        )}
      </div>
    </div>
  );
}
