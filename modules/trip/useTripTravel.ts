"use client";

// [여행루트] 보이는 Day들의 실제 이동시간을 가져오는 훅. (V6-a)
//
// 추정치는 이미 화면에 떠 있다(`routeLegs`). 이 훅은 그걸 **덮을 값만** 가져온다 →
//   실패는 오류가 아니라 "덮을 게 없음"이고, 화면은 조용히 추정치를 유지한다(useWeather 와 같은 태도).
//
// 💰 호출 규칙 (기획서 §8-2 4번)
//   - **Day당 1콜.** Day 가 3개 보이면 3콜이고, 방문지가 10곳이어도 Day당 1콜이다.
//   - 같은 (이동수단 + 지점들) 조합은 브라우저에서도 캐시해 둔다 → Day 탭을 오가도 재호출 없음.
//   - 키가 없다는 답을 한 번 받으면 **이 세션에서는 다시 묻지 않는다**(아래 moduleNote).
import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@/types";
import type { MeasuredLeg, TravelMode } from "./travel";

export interface TravelDayInput {
  dayId: string;
  /** 출발(숙소) → 방문지들. 구간 순서 그대로. */
  points: LatLng[];
}

export interface UseTripTravelResult {
  /** dayId → 구간별 실측값. 없는 Day는 추정치를 쓰면 된다. */
  byDay: Map<string, MeasuredLeg[]>;
  loading: boolean;
  /** 왜 추정치를 쓰는지 한 줄(키 없음·거부 등). 실측이 정상이면 null. */
  note: string | null;
}

/**
 * "서버가 실측을 못 준다"는 사실은 Day 와 무관한 환경 문제다(키 없음 등).
 * 컴포넌트 밖에 두는 이유: Day 를 넘길 때마다 같은 답을 다시 물으면 요청만 늘어난다.
 * 키를 새로 넣으면 새로고침으로 초기화된다 — 설정 화면은 어차피 새로고침을 거친다.
 */
let sessionNote: string | null = null;

function pointsSig(points: readonly LatLng[]): string {
  return points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(";");
}

export function useTripTravel(
  days: readonly TravelDayInput[],
  mode: TravelMode,
): UseTripTravelResult {
  const [byDay, setByDay] = useState<Map<string, MeasuredLeg[]>>(new Map());
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(sessionNote);

  /** `${mode}|${지점들}` → 실측 구간. 같은 경로를 두 번 묻지 않기 위한 기억. */
  const cache = useRef<Map<string, MeasuredLeg[]>>(new Map());

  // 지점이 2개 미만인 Day는 구간이 없다 → 애초에 부를 일이 없다.
  const targets = days
    .map((d) => ({ ...d, sig: pointsSig(d.points) }))
    .filter((d) => d.points.length >= 2);
  const signature = `${mode}|${targets.map((t) => `${t.dayId}@${t.sig}`).join("|")}`;

  useEffect(() => {
    if (targets.length === 0) {
      setByDay(new Map());
      return;
    }

    let cancelled = false;

    /** 캐시에 있는 것만으로 먼저 그린다 — 있는 값을 기다리게 하지 않는다. */
    const seeded = new Map<string, MeasuredLeg[]>();
    const missing: typeof targets = [];
    for (const t of targets) {
      const hit = cache.current.get(`${mode}|${t.sig}`);
      if (hit) seeded.set(t.dayId, hit);
      else missing.push(t);
    }
    setByDay(seeded);

    if (missing.length === 0 || sessionNote) return;

    setLoading(true);

    Promise.all(
      missing.map(async (t) => {
        try {
          const res = await fetch("/api/trip/travel", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode, points: t.points }),
          });
          const json = (await res.json()) as {
            available?: boolean;
            legs?: MeasuredLeg[];
            note?: string;
            error?: string;
          };
          if (!res.ok) return { dayId: t.dayId, note: json.error ?? `실측 실패 (${res.status})` };
          if (!json.available || !json.legs) {
            return { dayId: t.dayId, note: json.note ?? null };
          }
          cache.current.set(`${mode}|${t.sig}`, json.legs);
          return { dayId: t.dayId, legs: json.legs };
        } catch (err) {
          return { dayId: t.dayId, note: (err as Error).message };
        }
      }),
    )
      .then((results) => {
        if (cancelled) return;
        const firstNote = results.find((r) => r.note)?.note ?? null;
        if (firstNote) {
          // 환경 문제는 Day 하나의 문제가 아니다 → 세션 전체에 기억한다.
          sessionNote = firstNote;
          setNote(firstNote);
        }
        const next = new Map(seeded);
        for (const r of results) {
          if (r.legs) next.set(r.dayId, r.legs);
        }
        setByDay(next);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return { byDay, loading, note };
}
