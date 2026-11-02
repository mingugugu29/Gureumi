"use client";

// 주소 자동완성 검색. (Step 2, AC-1)
// PlaceAutocompleteElement(웹컴포넌트)를 컨테이너에 마운트한다(Google 자체 입력 UI).
import { useEffect, useRef, useState } from "react";
import {
  attachAutocomplete,
  type PlaceSelection,
} from "@/modules/location/geocode";

export interface AddressSearchProps {
  onSelect: (sel: PlaceSelection) => void;
  /** 입력 라벨. 기본 "숙소 위치"(v1 홈). 여행 만들기에서는 "여행지". */
  label?: string;
  /** 라벨 아래 안내문. 기본은 지도 클릭 안내. */
  hint?: string;
}

export default function AddressSearch({
  onSelect,
  label = "숙소 위치",
  hint = "또는 지도를 클릭 · 핀 드래그로 위치를 지정하세요.",
}: AddressSearchProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // 최신 onSelect를 ref로 유지해 autocomplete 1회만 부착
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // ⚠️ 부착이 **비동기**라서 생기는 경합이 있다. 개발 모드(StrictMode)는 효과를
    //   붙였다 떼고 다시 붙인다. 첫 정리가 도는 시점에는 아직 promise 가 안 끝나
    //   `cleanup` 이 비어 있어, 떼어낸 것 없이 두 번째가 또 붙는다
    //   → 검색 입력칸이 **두 개**로 보인다(폰 미리보기에서 눈에 띄었다).
    //   깃발을 세워, 늦게 도착한 쪽은 자기가 붙인 것을 스스로 치우게 한다.
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    attachAutocomplete(container, (sel) => onSelectRef.current(sel))
      .then((fn) => {
        if (cancelled) {
          fn();
          return;
        }
        cleanup = fn;
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium tracking-tightish text-muted">
        {label}
      </label>
      {/* PlaceAutocompleteElement가 이 컨테이너 안에 렌더된다. */}
      <div ref={containerRef} className="w-full" />
      {error ? (
        <p className="text-xs leading-relaxed text-amber-600">
          주소 검색을 사용할 수 없습니다: {error}
          <br />
          <span className="text-muted-soft">지도를 직접 클릭해 위치를 지정할 수 있어요.</span>
        </p>
      ) : (
        <p className="text-xs text-muted-soft">{hint}</p>
      )}
    </div>
  );
}
