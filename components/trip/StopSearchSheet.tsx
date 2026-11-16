"use client";

// [여행루트] 직접 검색해서 Day 에 담기. (V5-d)
//
// 왜 이제 되나 (오래 `disabled` 였던 이유를 바로잡아 둔다)
//   "직접 검색 = Places **서버** 키가 필요하다"고 보고 V4 로 미뤄 뒀었다. 사실이 아니다.
//   표지에서 여행지를 찾을 때 쓰는 **브라우저 자동완성**(PlaceAutocompleteElement)이
//   이름·좌표·place_id·타입까지 그대로 준다. 서버 키도 Supabase 도 필요 없다.
//   → 2026-11-02 오너 지적("선택이 안 된다")으로 연결했다.
//
// 💰 비용: Autocomplete → fetchFields 1회(Essentials). 체크포인트 §5 의 규칙 그대로다.
//   사진은 가져오지 않는다 — 목록에 사진을 깔지 않는다는 규칙도 그대로 지킨다.
import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import AddressSearch from "@/components/AddressSearch";
import type { PlaceSelection } from "@/modules/location/geocode";
import { searchedPlaceName } from "@/modules/trip/placeFromSearch";
import type { ImportablePlace } from "@/modules/trip/importPlaces";
import ImportFromTrips from "./ImportFromTrips";
import YoutuberPlaces from "./YoutuberPlaces";
import type { LatLng } from "@/types";

export interface StopSearchSheetProps {
  /** 어느 Day 에 담는지 — 제목에 쓴다. 전체 보기에서 Day 를 헷갈리면 안 된다. */
  dayIndex: number;
  onPick: (selection: PlaceSelection) => void;
  /**
   * 저장한 다른 여행에서 가져오기(2026-11-13). 없으면 그 탭을 그리지 않는다.
   * 담아도 시트는 닫히지 않는다 — 여러 곳을 연달아 담는 경우가 많다.
   */
  importFrom?: {
    currentTripId: string;
    existingPlaceIds: ReadonlySet<string>;
    onImport: (place: ImportablePlace) => void;
    /** 저장한 여행이 없을 때 예시 여행을 보여줄지(샘플·초안 편집기에서만). */
    samples?: boolean;
    /** 여행 기준 위치 — 유튜버 탭이 "근처"를 재는 곳(2026-11-13). */
    base?: LatLng;
  };
  onClose: () => void;
}

export default function StopSearchSheet({
  dayIndex,
  onPick,
  importFrom,
  onClose,
}: StopSearchSheetProps) {
  const [tab, setTab] = useState<"search" | "trips" | "youtube">("search");
  const TABS = importFrom?.base
    ? ([
        ["search", "검색"],
        ["trips", "내 여행"],
        ["youtube", "유튜버"],
      ] as const)
    : ([
        ["search", "검색"],
        ["trips", "내 여행에서"],
      ] as const);
  /** 고른 장소. 바로 담지 않고 한 번 보여준다 — 자동완성은 엉뚱한 걸 잘 고른다. */
  const [picked, setPicked] = useState<PlaceSelection | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="장소 검색해서 담기"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl glass-sheet p-5 pb-safe lg:max-w-lg lg:rounded-3xl lg:pb-5"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tightish text-ink">
              <Search aria-hidden size={18} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />Day{dayIndex}에 담을 장소
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {tab === "search"
                ? "가게·명소 이름으로 찾아서 바로 담을 수 있어요"
                : tab === "trips"
                  ? "저장해 둔 다른 여행의 장소를 골라 담아요"
                  : "유튜버를 찾으면 그 영상에 나온 가게를 근처 순으로 보여 줘요"}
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
        </header>

        {importFrom && (
          <div
            role="tablist"
            aria-label="담는 방법"
            className={`mt-4 grid ${TABS.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-1 rounded-full bg-paper-soft p-1`}
            onKeyDown={(e) => {
              // 탭 목록 규칙: 좌우 화살표로 옮기고, 옮긴 탭에 초점을 둔다
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
              e.preventDefault();
              const keys = TABS.map(([k]) => k);
              const i = keys.indexOf(tab);
              const next =
                e.key === "Home" ? keys[0] : e.key === "End" ? keys[keys.length - 1] : keys[(i + (e.key === "ArrowRight" ? 1 : keys.length - 1)) % keys.length];
              setTab(next);
              document.getElementById(`stop-sheet-tab-${next}`)?.focus();
            }}
          >
            {TABS.map(([key, label]) => (
              <button
                key={key}
                id={`stop-sheet-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={tab === key}
                aria-controls="stop-sheet-panel"
                tabIndex={tab === key ? 0 : -1}
                onClick={() => setTab(key)}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${tab === key ? "bg-surface text-ink shadow-soft" : "text-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div
          id="stop-sheet-panel"
          role={importFrom ? "tabpanel" : undefined}
          aria-labelledby={importFrom ? `stop-sheet-tab-${tab}` : undefined}
        >
        {importFrom?.base && tab === "youtube" ? (
          <YoutuberPlaces
            base={importFrom.base}
            dayIndex={dayIndex}
            existingPlaceIds={importFrom.existingPlaceIds}
            onImport={importFrom.onImport}
          />
        ) : importFrom && tab === "trips" ? (
          <ImportFromTrips
            currentTripId={importFrom.currentTripId}
            dayIndex={dayIndex}
            existingPlaceIds={importFrom.existingPlaceIds}
            onImport={importFrom.onImport}
            samples={importFrom.samples}
          />
        ) : (
        <>
        <div className="mt-4">
          <AddressSearch
            label="장소 이름"
            hint="예: 베테랑 칼국수, 전주 한옥마을, 전주역"
            onSelect={setPicked}
          />
        </div>

        {picked && (
          // 고른 걸 한 번 보여주고 확인받는다. 자동완성은 비슷한 이름을 잘 집어서,
          // 바로 담으면 "왜 다른 데가 들어갔지"가 된다. 되돌리려면 지웠다 다시 찾아야 한다.
          <section className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 p-4">
            <p className="text-sm font-bold text-ink">
              {searchedPlaceName(picked)}
            </p>
            <p className="mt-0.5 break-keep text-xs text-muted">
              {picked.formattedAddress}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onPick(picked)}
                className="flex-1 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper transition hover:bg-brand-600"
              >
                Day{dayIndex}에 담기
              </button>
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="rounded-xl border border-brand-200 bg-surface px-4 py-2.5 text-sm font-medium text-brand-700"
              >
                다시 찾기
              </button>
            </div>
          </section>
        )}
        </>
        )}
        </div>

        <p className="mt-5 text-xs leading-relaxed text-muted-soft">
          담은 장소는 저장을 눌러야 남아요.
        </p>
      </div>
    </div>
  );
}
