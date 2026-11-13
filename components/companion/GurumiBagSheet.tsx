"use client";

// [동행] 구르미 가방 — 여행지마다 모은 아이템 도감. 하나를 골라 구르미 옆에 띄울 수 있다. (2026-11-13)
//
// body 로 포털을 띄운다 — 편집기 셸은 화면 전환 중 transform 이 걸려서, 그 안의 position:fixed 는
//   화면이 아니라 셸 기준으로 비뚤게 뜬다(RouteEditor 의 다른 시트들이 셸 밖에 있는 이유와 같다).
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { SOUVENIRS, STAMP_SOUVENIR, souvenirCount, type GurumiBag } from "@/modules/companion/souvenir";

export interface GurumiBagSheetProps {
  bag: GurumiBag;
  onWear: (souvenirId: string | null) => void;
  onClose: () => void;
}

const ENTRIES = [...SOUVENIRS, STAMP_SOUVENIR];

export default function GurumiBagSheet({ bag, onWear, onClose }: GurumiBagSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      // 초점 가두기 — 모달이 열려 있는 동안 Tab 이 뒤의 편집기로 새지 않게
      if (e.key !== "Tab" || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled])")];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!dialogRef.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.(); // 닫으면 연 버튼으로 초점을 돌려준다
    };
  }, [onClose]);

  const collected = ENTRIES.filter((s) => souvenirCount(bag, s.id) > 0).length;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center" onClick={onClose} role="presentation">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gurumi-bag-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-paper p-5 pb-safe lg:max-w-lg lg:rounded-3xl lg:pb-5"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 id="gurumi-bag-title" className="text-lg font-bold tracking-tightish text-ink">
              🎒 구르미 가방
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              여행 첫날 그 지역 아이템을 받아요 · {collected}/{ENTRIES.length} 모음
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft"
          >
            ✕
          </button>
        </header>

        <p className="mt-3 text-xs text-muted">골라 두면 여행이 없을 때도 구르미 옆에 떠 있어요. 여행 중에는 그 여행지 아이템이 먼저예요.</p>

        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ENTRIES.map((s) => {
            const count = souvenirCount(bag, s.id);
            const worn = bag.worn === s.id;
            if (count === 0) {
              return (
                <li key={s.id} className="rounded-2xl border border-dashed border-line px-3 py-3 text-center">
                  <p className="text-2xl opacity-40" aria-hidden>
                    ❓
                  </p>
                  <p className="mt-1 text-xs font-medium text-muted-soft">{s.region}</p>
                  <p className="sr-only">아직 못 받은 아이템</p>
                </li>
              );
            }
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onWear(s.id)}
                  aria-pressed={worn}
                  className={`w-full rounded-2xl border px-3 py-3 text-center transition ${worn ? "border-brand-400 bg-brand-50" : "border-line bg-surface hover:border-brand-300"}`}
                >
                  <span className="block text-2xl" aria-hidden>
                    {s.emoji}
                  </span>
                  <span className="mt-1 block text-xs font-semibold text-ink">{s.name}</span>
                  <span className="block text-[11px] text-muted">
                    {s.region}
                    {count > 1 ? ` · ×${count}` : ""}
                  </span>
                  <span className={`mt-1 block text-[11px] font-medium ${worn ? "text-brand-700" : "text-muted-soft"}`}>{worn ? "띄우는 중" : "띄우기"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
