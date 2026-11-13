"use client";

// [동행] 구르미 가방 — 이 브라우저에 저장. (2026-11-13)
//
// 저장소 읽기·쓰기는 전부 try/catch — 시크릿 창·저장 차단이어도 화면은 돈다(가방이 비어 보일 뿐).
// 다른 탭에서 받은 아이템도 `storage` 이벤트로 따라온다.
import { useCallback, useEffect, useRef, useState } from "react";
import { BAG_STORAGE_KEY, EMPTY_BAG, parseBag, withSouvenir, withWorn, type GurumiBag } from "./souvenir";

/** 저장소를 못 읽으면 null — 부르는 쪽이 "지금 화면의 가방"을 대신 쓴다(빈 가방으로 덮지 않게). */
function readBag(): GurumiBag | null {
  try {
    return parseBag(localStorage.getItem(BAG_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** 저장. 실패하면 false — 저장이 막혀도 지금 화면에서는 보인다. */
function writeBag(bag: GurumiBag): boolean {
  try {
    localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(bag));
    return true;
  } catch {
    return false;
  }
}

export interface UseGurumiBag {
  bag: GurumiBag;
  /** 첫 읽기가 끝났는가 — 그 전에는 "받았다" 알림을 띄우지 않는다. */
  ready: boolean;
  /** 아이템 넣기. 새로 들어갔으면 true. */
  collect: (souvenirId: string, tripKey: string) => boolean;
  wear: (souvenirId: string | null) => void;
}

export function useGurumiBag(): UseGurumiBag {
  const [bag, setBag] = useState<GurumiBag>(EMPTY_BAG);
  const [ready, setReady] = useState(false);
  /** 화면의 최신 가방 — 저장소가 막혔을 때 기준이 된다. */
  const current = useRef<GurumiBag>(EMPTY_BAG);
  /** 쓰기가 한 번이라도 실패했으면 저장소는 화면보다 옛것이다 → 그 뒤로는 화면 기준으로 고친다. */
  const writeFailed = useRef(false);
  const show = useCallback((next: GurumiBag) => {
    current.current = next;
    setBag(next);
  }, []);

  useEffect(() => {
    show(readBag() ?? EMPTY_BAG);
    setReady(true);
    function sync(e: StorageEvent) {
      if (e.key !== BAG_STORAGE_KEY) return;
      const latest = readBag();
      if (latest) show(latest);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [show]);

  /** 저장소의 **최신 값 위에** 바꾼다 — 다른 탭이 그사이 넣은 아이템을 덮어쓰지 않게. */
  const update = useCallback((change: (latest: GurumiBag) => GurumiBag): boolean => {
    const latest = (writeFailed.current ? null : readBag()) ?? current.current;
    const next = change(latest);
    if (next === latest) {
      show(latest);
      return false;
    }
    if (!writeBag(next)) writeFailed.current = true;
    show(next);
    return true;
  }, [show]);

  const collect = useCallback(
    (souvenirId: string, tripKey: string) => update((latest) => withSouvenir(latest, souvenirId, tripKey)),
    [update],
  );
  const wear = useCallback((souvenirId: string | null) => void update((latest) => withWorn(latest, souvenirId)), [update]);

  return { bag, ready, collect, wear };
}
