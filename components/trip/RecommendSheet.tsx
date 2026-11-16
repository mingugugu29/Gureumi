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
import type { PickKind } from "@/modules/trip/recommend";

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
  onPick: (kind: PickKind) => void;
  onAutoFill: () => void;
  onClose: () => void;
}

export default function RecommendSheet({
  dayIndex,
  stopCount,
  busy,
  notice,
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
            <p className="mt-0.5 text-xs text-muted">마지막 장소(없으면 숙소) 근처에서 찾아요</p>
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

        {/* 한 곳 고르기 */}
        <div className="mt-4 grid grid-cols-4 gap-2">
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
