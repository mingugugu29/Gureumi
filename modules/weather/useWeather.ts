"use client";

// [날씨] 여행 날짜들의 날씨를 가져오는 훅. (W1)
//
// 키가 없거나 기상청이 실패해도 화면은 날씨 없이 정상 동작해야 한다 →
//   오류는 던지지 않고 상태로만 남기고, 날씨 칸은 조용히 비운다.
import { useEffect, useState } from "react";
import type { DayWeather, LatLng } from "@/types";

export interface UseWeatherResult {
  /** 날짜 → 날씨. 아직 못 받았으면 비어 있다. */
  byDate: Map<string, DayWeather>;
  loading: boolean;
  /**
   * 사람이 읽을 수 있는 실패 사유. 없으면 null.
   *
   * ⚠️ 기상청이 막힌 것은 여기 오지 않는다 — Open-Meteo 가 바닥을 받치므로
   *   그건 **실패가 아니다**. 그 사정은 `note` 로 온다.
   */
  problem: string | null;
  /** 기상청을 왜 못 썼는지 한 줄(설정 화면·디버깅용). 날씨는 정상이다. */
  note: string | null;
  /** 실제로 덮어쓴 출처. 기상청이 먹혔으면 "kma", 아니면 null. */
  overlay: "kma" | null;
}

export function useWeather(
  base: LatLng | null,
  dates: string[],
): UseWeatherResult {
  const [byDate, setByDate] = useState<Map<string, DayWeather>>(new Map());
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<"kma" | null>(null);

  // 좌표·날짜가 같으면 다시 부르지 않도록 문자열 키로 비교
  const key = base ? `${base.lat},${base.lng}|${dates.join(",")}` : "";

  useEffect(() => {
    if (!base || dates.length === 0) return;
    let cancelled = false;

    setLoading(true);
    setProblem(null);
    setNote(null);

    const params = new URLSearchParams({
      lat: String(base.lat),
      lng: String(base.lng),
      dates: dates.join(","),
    });

    fetch(`/api/weather?${params.toString()}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          days?: DayWeather[];
          error?: string;
          kmaNote?: string;
          sources?: { overlay?: "kma" | null };
        };
        if (cancelled) return;
        if (!res.ok) {
          setProblem(json.error ?? `날씨를 불러오지 못했어요 (${res.status})`);
          return;
        }
        setByDate(new Map((json.days ?? []).map((d) => [d.date, d])));
        setNote(json.kmaNote ?? null);
        setOverlay(json.sources?.overlay ?? null);
      })
      .catch((err: Error) => {
        if (!cancelled) setProblem(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { byDate, loading, problem, note, overlay };
}
