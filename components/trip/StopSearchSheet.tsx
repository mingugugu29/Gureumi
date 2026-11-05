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
import { useEffect, useState } from "react";
import AddressSearch from "@/components/AddressSearch";
import type { PlaceSelection } from "@/modules/location/geocode";
import { searchedPlaceName } from "@/modules/trip/placeFromSearch";

export interface StopSearchSheetProps {
  /** 어느 Day 에 담는지 — 제목에 쓴다. 전체 보기에서 Day 를 헷갈리면 안 된다. */
  dayIndex: number;
  onPick: (selection: PlaceSelection) => void;
  onClose: () => void;
}

export default function StopSearchSheet({
  dayIndex,
  onPick,
  onClose,
}: StopSearchSheetProps) {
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
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-paper p-5 pb-safe lg:max-w-lg lg:rounded-3xl lg:pb-5"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tightish text-ink">
              🔍 Day{dayIndex}에 담을 장소
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              가게·명소 이름으로 찾아서 바로 담을 수 있어요
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft"
          >
            ✕
          </button>
        </header>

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

        <p className="mt-5 text-xs leading-relaxed text-muted-soft">
          ⚠️ 지금은 목업이라 새로고침하면 담은 장소가 사라져요. (V4에서 저장 연결)
        </p>
      </div>
    </div>
  );
}
