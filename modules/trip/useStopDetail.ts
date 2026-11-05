"use client";

// [여행루트] 장소 상세를 가져오는 훅. (V6-b)
//
// 태도 (useTripTravel·useWeather 와 같다)
//   상세는 **없어도 시트가 열리는 값**이다. 이름·평점·메모·투표는 이미 들고 있고,
//   여기서 더해지는 건 영업시간·사진·구글지도 링크뿐이다. 그래서 실패는 오류가 아니라
//   "더할 게 없음"이고, 시트는 아는 것만 보여주며 **왜 모르는지는 밝힌다**(stopDetail.ts).
//
// 💰 호출 규칙 (기획서 §8-2)
//   - **시트를 연 장소 하나만** 부른다. 목록을 열 때 미리 받아 두지 않는다 —
//     7곳짜리 여행을 열기만 해도 7콜이 나가는 건 목록에 사진을 까는 것과 같은 잘못이다.
//   - 목업 장소(`mock_…`)는 **아예 부르지 않는다.** Google 에 없는 id 라 404 를 돈값 주고 받는다.
//   - 같은 장소를 다시 열면 브라우저 기억에서 꺼낸다(서버 캐시까지 가지 않는다).
import { useEffect, useRef, useState } from "react";
import type { PlaceDetailsPayload } from "@/modules/recommendation/details";
import { isMockPlaceId } from "./stopDetail";

export interface UseStopDetailResult {
  details: PlaceDetailsPayload | null;
  loading: boolean;
  /** 왜 못 받았는지 한 줄. 정상이면 null. 화면 문구는 stopDetail.ts 가 만든다. */
  note: string | null;
}

/** placeId → 상세. 시트를 닫았다 다시 열어도 다시 묻지 않는다. */
const memory = new Map<string, PlaceDetailsPayload>();

/**
 * 서버에 장소 키가 없다는 답은 **장소와 무관한 환경 문제**다.
 * 한 번 받으면 이 세션에서는 다시 묻지 않는다(useTripTravel 의 sessionNote 와 같은 이유).
 */
let sessionNote: string | null = null;

export function useStopDetail(placeId: string | null): UseStopDetailResult {
  const [details, setDetails] = useState<PlaceDetailsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(sessionNote);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // 시트가 닫혔거나(placeId 없음) 목업이면 부를 것이 없다.
    if (!placeId || isMockPlaceId(placeId)) {
      setDetails(null);
      setLoading(false);
      return;
    }

    const cached = memory.get(placeId);
    if (cached) {
      setDetails(cached);
      setLoading(false);
      return;
    }

    if (sessionNote) {
      setDetails(null);
      setNote(sessionNote);
      return;
    }

    const controller = new AbortController();
    abortRef.current?.abort(); // 빠르게 다른 카드를 열면 앞 요청은 버린다
    abortRef.current = controller;
    setLoading(true);
    setDetails(null);

    fetch(`/api/places/details?placeId=${encodeURIComponent(placeId)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = (await res.json()) as {
          details?: PlaceDetailsPayload;
          error?: string;
        };
        if (!res.ok || !json.details) {
          const why = json.error ?? `상세를 받지 못했어요 (${res.status})`;
          // 키 없음(503)은 환경 문제 → 세션 전체에 기억한다. 나머지는 이 장소만의 일이다.
          if (res.status === 503) sessionNote = why;
          setNote(why);
          return;
        }
        memory.set(placeId, json.details);
        setDetails(json.details);
        setNote(null);
      })
      .catch((err: Error) => {
        if (err.name === "AbortError") return;
        setNote(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [placeId]);

  return { details, loading, note };
}
