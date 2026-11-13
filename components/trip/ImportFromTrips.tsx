"use client";

// [여행루트] 저장한 다른 여행에서 장소 가져오기 — 검색 시트의 두 번째 탭. (2026-11-13)
//
// 흐름: 내 여행 목록(GET /api/trips) → 하나 고르기 → 그 여행의 Day 별 장소(GET /api/trips/[id]) → "담기".
//   여러 곳을 연달아 담는 일이 많아서 담아도 시트를 닫지 않는다. 담은 곳은 "담음 ✓" 로 바뀐다.
import { useEffect, useRef, useState } from "react";
import type { Category } from "@/types";
import type { ImportableDay, ImportablePlace } from "@/modules/trip/importPlaces";
import { SAMPLE_IMPORT_TRIPS } from "@/modules/trip/sampleTrips";

const CATEGORY_EMOJI: Record<Category, string> = { restaurant: "🍽️", cafe: "☕", activity: "🎡", other: "📍" };

interface TripSummary {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  stopCount: number;
}

export interface ImportFromTripsProps {
  /** 지금 편집 중인 여행 — 목록에서 뺀다(자기 자신에서 가져올 일은 없다). */
  currentTripId: string;
  dayIndex: number;
  /** 지금 Day 에 이미 있는 장소 — "담음" 으로 보여준다. */
  existingPlaceIds: ReadonlySet<string>;
  onImport: (place: ImportablePlace) => void;
  /**
   * 저장한 여행이 없거나 저장소가 연결 안 됐을 때 **예시 여행**을 대신 보여줄지(샘플·초안 편집기에서만).
   * 저장한 여행(실DB) 편집기에서는 false — 진짜 목록에 가짜를 섞지 않는다.
   */
  samples?: boolean;
}

const SAMPLE_SUMMARIES: TripSummary[] = SAMPLE_IMPORT_TRIPS.map((t) => ({
  id: t.id,
  title: t.title,
  startDate: t.startDate,
  endDate: t.endDate,
  stopCount: t.days.reduce((n, d) => n + d.places.length, 0),
}));

async function errorFrom(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string; code?: string };
    if (json.code === "unconfigured") return "저장소가 연결되면 저장한 여행에서 가져올 수 있어요.";
    if (json.error) return json.error;
  } catch {
    // JSON 이 아닐 수 있다
  }
  return `불러오지 못했어요 (${res.status})`;
}

export default function ImportFromTrips({ currentTripId, dayIndex, existingPlaceIds, onImport, samples = false }: ImportFromTripsProps) {
  const [trips, setTrips] = useState<TripSummary[] | null>(null);
  /** 예시 여행을 보여주는 중인가 — 목록 위에 "예시" 라고 밝힌다. */
  const [sampleMode, setSampleMode] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [days, setDays] = useState<ImportableDay[] | null>(null);
  const [loadingDays, setLoadingDays] = useState(false);
  /** 이번에 담은 것 — 부모 상태가 반영되기 전에도 버튼이 바로 바뀌게. */
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  /** 늦게 온 옛 응답(A 를 열었다 B 로 바꾼 경우)이 지금 화면을 덮지 않게. */
  const openSeq = useRef(0);
  /** 화면이 다시 그려지기 전 연타 막기 — state 는 다음 그림에서야 바뀐다. */
  const taken = useRef(new Set<string>());

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/trips", { cache: "no-store" });
        if (!res.ok) throw new Error(await errorFrom(res));
        const json = (await res.json()) as { trips: TripSummary[] };
        const mine = json.trips.filter((t) => t.id !== currentTripId && t.stopCount > 0);
        if (!alive) return;
        if (mine.length === 0 && samples) {
          setTrips(SAMPLE_SUMMARIES);
          setSampleMode(true);
        } else setTrips(mine);
      } catch (e) {
        if (!alive) return;
        if (samples) {
          setTrips(SAMPLE_SUMMARIES);
          setSampleMode(true);
        } else setProblem(e instanceof Error ? e.message : "내 여행을 불러오지 못했어요");
      }
    })();
    return () => {
      alive = false;
    };
  }, [currentTripId, samples]);

  async function open(id: string) {
    const mine = ++openSeq.current;
    setOpenId(id);
    setDays(null);
    setLoadingDays(true);
    setProblem(null);
    const sample = sampleMode ? SAMPLE_IMPORT_TRIPS.find((t) => t.id === id) : undefined;
    if (sample) {
      setDays(sample.days);
      setLoadingDays(false);
      return;
    }
    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = (await res.json()) as { days: ImportableDay[] };
      if (mine === openSeq.current) setDays(json.days);
    } catch (e) {
      if (mine === openSeq.current) setProblem(e instanceof Error ? e.message : "장소를 불러오지 못했어요");
    } finally {
      if (mine === openSeq.current) setLoadingDays(false);
    }
  }

  function back() {
    openSeq.current++; // 진행 중인 응답은 버린다
    setOpenId(null);
    setDays(null);
    setLoadingDays(false);
    setProblem(null);
  }

  function take(place: ImportablePlace) {
    if (taken.current.has(place.placeId)) return;
    taken.current.add(place.placeId);
    onImport(place);
    setAdded((prev) => new Set(prev).add(place.placeId));
  }

  if (problem && !openId) return <p role="alert" className="mt-4 text-sm text-muted">{problem}</p>;
  if (!trips) return <p className="mt-4 text-sm text-muted">내 여행을 불러오는 중…</p>;
  if (trips.length === 0) {
    return <p className="mt-4 text-sm text-muted">장소가 담긴 다른 저장 여행이 없어요. 여행을 저장하면 여기서 다시 쓸 수 있어요.</p>;
  }

  const current = trips.find((t) => t.id === openId);

  if (!current) {
    return (
      <>
      {sampleMode && (
        <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
          저장한 여행이 아직 없어서 <strong>예시 여행</strong>을 보여 드려요. 여행을 저장하면 여기에 내 여행이 나와요.
        </p>
      )}
      <ul className="mt-4 space-y-2">
        {trips.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => void open(t.id)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left transition hover:border-brand-300"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{t.title}</span>
                <span className="block text-xs text-muted">
                  {t.startDate} ~ {t.endDate} · {t.stopCount}곳
                </span>
              </span>
              <span aria-hidden className="text-muted">›</span>
            </button>
          </li>
        ))}
      </ul>
      </>
    );
  }

  return (
    <div className="mt-4">
      <button type="button" onClick={back} className="text-xs text-muted underline-offset-2 hover:underline">
        ‹ 내 여행 목록
      </button>
      <h3 className="mt-2 text-sm font-bold text-ink">{current.title}</h3>
      {problem && <p role="alert" className="mt-2 text-xs text-amber-700">{problem}</p>}
      {loadingDays && <p className="mt-3 text-xs text-muted">장소를 불러오는 중…</p>}
      {days && days.length === 0 && <p className="mt-3 text-xs text-muted">가져올 수 있는 장소가 없어요.</p>}
      {days?.map((day) => (
        <section key={day.dayIndex} className="mt-3">
          <h4 className="text-xs font-semibold text-muted">
            Day{day.dayIndex}
            {day.date ? ` · ${day.date}` : ""}
          </h4>
          <ul className="mt-1 space-y-1.5">
            {day.places.map((place) => {
              const done = existingPlaceIds.has(place.placeId) || added.has(place.placeId);
              return (
                <li key={place.placeId} className="flex items-center gap-3 rounded-xl bg-paper-soft px-3 py-2">
                  <span aria-hidden>{CATEGORY_EMOJI[place.category]}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{place.name}</span>
                  <button
                    type="button"
                    disabled={done}
                    onClick={() => take(place)}
                    aria-label={done ? `${place.name} 이미 Day${dayIndex}에 있음` : `${place.name} Day${dayIndex}에 담기`}
                    className="shrink-0 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-paper disabled:bg-transparent disabled:text-brand-700"
                  >
                    {done ? "담음 ✓" : "담기"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
