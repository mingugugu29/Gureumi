"use client";

// [동행] 구르미 간식창고(옛 이름 "가방") — 여행지 특산품 도감. (2026-11-13, 오너: 이름을 간식창고로)
//   특산품은 그 여행의 간식이 되고, 받은 것은 여기 남는다. (모자·착용은 오너 요청으로 뺐다)
//
// body 로 포털을 띄운다 — 편집기 셸은 화면 전환 중 transform 이 걸려서, 그 안의 position:fixed 는
//   화면이 아니라 셸 기준으로 비뚤게 뜬다(RouteEditor 의 다른 시트들이 셸 밖에 있는 이유와 같다).
import { BookMarked, ShoppingBasket, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { SOUVENIRS, STAMP_SOUVENIR, collectedCount, souvenirCount, type GurumiBag } from "@/modules/companion/souvenir";

export interface GurumiBagSheetProps {
  bag: GurumiBag;
  onClose: () => void;
}

const ENTRIES = [...SOUVENIRS, STAMP_SOUVENIR];

export default function GurumiBagSheet({ bag, onClose }: GurumiBagSheetProps) {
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

  const collected = collectedCount(bag);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center" onClick={onClose} role="presentation">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gurumi-bag-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl glass-sheet p-5 pb-safe lg:max-w-lg lg:rounded-3xl lg:pb-5"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 id="gurumi-bag-title" className="text-lg font-bold tracking-tightish text-ink">
              <ShoppingBasket aria-hidden size={18} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />구르미 간식창고
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              다녀온 여행지 특산품이 쌓여요 — 구르미 간식이 바로 그 특산품이에요
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft"
          >
            <X aria-hidden size={18} strokeWidth={1.75} />
          </button>
        </header>

        <section aria-labelledby="gurumi-dex-title" className="mt-4">
          <h3 id="gurumi-dex-title" className="text-sm font-semibold text-ink">
            <BookMarked aria-hidden size={14} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />특산품 도감 · {collected}/{ENTRIES.length}
          </h3>
          <p className="mt-0.5 text-xs text-muted">여행 첫날 그 지역 특산품을 받아요. 구르미 간식이 바로 그 특산품이에요.</p>
          <ul className="mt-2 grid grid-cols-3 gap-2">
            {ENTRIES.map((s) => {
              const count = souvenirCount(bag, s.id);
              if (count === 0) {
                return (
                  <li key={s.id} className="rounded-2xl border border-dashed border-line px-2 py-3 text-center">
                    <p className="text-2xl opacity-40" aria-hidden>
                      ❓
                    </p>
                    <p className="mt-1 text-xs font-medium text-muted-soft">{s.region}</p>
                    <p className="sr-only">아직 못 받은 특산품</p>
                  </li>
                );
              }
              return (
                <li key={s.id} className="rounded-2xl border border-line bg-surface px-2 py-3 text-center">
                  <p className="text-2xl" aria-hidden>
                    {s.emoji}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-ink">{s.name}</p>
                  <p className="text-[11px] text-muted">
                    {s.region}
                    {count > 1 ? ` · ×${count}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>,
    document.body,
  );
}
