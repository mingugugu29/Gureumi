"use client";

// [유튜버 맛집] 장소 검색 시트의 세 번째 탭 — 유튜버를 찾아, 그 사람 영상에 나온 가게를 근처 순으로. (2026-11-13)
//
// 말을 조심한다: "추천"이 아니라 **"영상에 나온 곳"**이다. 유튜버가 우리 앱을 보증하는 것처럼 보이면 안 된다
//   (유명인 이름을 영업에 쓰는 문제). 그래서 원본 영상 링크를 늘 함께 보여 준다.
import { useRef, useState } from "react";
import type { Category, LatLng } from "@/types";
import type { ImportablePlace } from "@/modules/trip/importPlaces";

interface Channel {
  channelId: string;
  title: string;
  thumbnail: string | null;
  description: string;
}

interface FoundPlace {
  placeId: string;
  name: string;
  category: Category;
  lat: number;
  lng: number;
  address: string;
  distanceM: number;
  approximate: boolean;
  note: string | null;
  googleMapsUri?: string;
  primaryType?: string;
  videos: Array<{ videoId: string; title: string }>;
}

interface PlacesResult {
  channelTitle: string;
  places: FoundPlace[];
  stats: { videosScanned: number; candidates: number; lookedUp: number; located: number };
}

export interface YoutuberPlacesProps {
  /** 여행 기준 위치(숙소·만나는 곳). */
  base: LatLng;
  dayIndex: number;
  existingPlaceIds: ReadonlySet<string>;
  onImport: (place: ImportablePlace) => void;
}

const EMOJI: Record<Category, string> = { restaurant: "🍽️", cafe: "☕", activity: "🎡", other: "📍" };
const RADII = [5, 20, 50] as const;

async function errorFrom(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string; code?: string };
    if (json.code === "no_key") return "YouTube API 키가 아직 설정되지 않았어요. (Vercel 환경변수 YOUTUBE_API_KEY)";
    if (json.error) return json.error;
  } catch {
    // JSON 이 아닐 수 있다
  }
  return `불러오지 못했어요 (${res.status})`;
}

function km(m: number): string {
  return m < 1000 ? `${m}m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)}km`;
}

export default function YoutuberPlaces({ base, dayIndex, existingPlaceIds, onImport }: YoutuberPlacesProps) {
  const [q, setQ] = useState("");
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [result, setResult] = useState<PlacesResult | null>(null);
  const [busy, setBusy] = useState<"channels" | "places" | "locating" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [radius, setRadius] = useState<(typeof RADII)[number]>(20);
  /** null = 여행 기준 위치, 값이 있으면 내 위치. */
  const [myLocation, setMyLocation] = useState<LatLng | null>(null);
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const taken = useRef(new Set<string>());
  /** 늦게 온 옛 응답이 지금 화면을 덮지 않게. */
  const seq = useRef(0);

  const center = myLocation ?? base;

  async function searchChannels() {
    const query = q.trim();
    if (!query) return;
    const mine = ++seq.current;
    setBusy("channels");
    setProblem(null);
    setChannel(null);
    setResult(null);
    try {
      const res = await fetch(`/api/youtube/channels?q=${encodeURIComponent(query)}`);
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = (await res.json()) as { channels: Channel[] };
      if (mine === seq.current) setChannels(json.channels);
    } catch (e) {
      if (mine === seq.current) setProblem(e instanceof Error ? e.message : "검색하지 못했어요");
    } finally {
      if (mine === seq.current) setBusy(null);
    }
  }

  async function loadPlaces(ch: Channel, at: LatLng, r: number) {
    const mine = ++seq.current;
    setChannel(ch);
    setResult(null);
    setBusy("places");
    setProblem(null);
    try {
      const qs = new URLSearchParams({ channelId: ch.channelId, lat: String(at.lat), lng: String(at.lng), radiusKm: String(r) });
      const res = await fetch(`/api/youtube/places?${qs.toString()}`);
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = (await res.json()) as PlacesResult;
      if (mine === seq.current) setResult(json);
    } catch (e) {
      if (mine === seq.current) setProblem(e instanceof Error ? e.message : "가게를 불러오지 못했어요");
    } finally {
      if (mine === seq.current) setBusy(null);
    }
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setProblem("이 브라우저는 위치를 알려 주지 않아요.");
      return;
    }
    setBusy("locating");
    setProblem(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const at = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMyLocation(at);
        setBusy(null);
        if (channel) void loadPlaces(channel, at, radius);
      },
      () => {
        setBusy(null);
        setProblem("내 위치를 가져오지 못했어요. 위치 권한을 확인해 주세요.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  function useTripBase() {
    setMyLocation(null);
    if (channel) void loadPlaces(channel, base, radius);
  }

  function changeRadius(r: (typeof RADII)[number]) {
    setRadius(r);
    if (channel) void loadPlaces(channel, center, r);
  }

  function take(p: FoundPlace) {
    if (taken.current.has(p.placeId)) return;
    taken.current.add(p.placeId);
    onImport({
      placeId: p.placeId,
      name: p.name,
      category: p.category,
      lat: p.lat,
      lng: p.lng,
      ...(p.primaryType ? { primaryType: p.primaryType } : {}),
      ...(p.googleMapsUri ? { googleMapsUri: p.googleMapsUri } : {}),
    });
    setAdded((prev) => new Set(prev).add(p.placeId));
  }

  return (
    <div className="mt-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void searchChannels();
        }}
        className="flex gap-2"
      >
        <label htmlFor="youtuber-q" className="sr-only">
          유튜버 이름
        </label>
        <input
          id="youtuber-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={60}
          placeholder="유튜버 이름 (예: 먹방 채널 이름)"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink"
        />
        <button type="submit" disabled={!q.trim() || busy !== null} className="rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper disabled:opacity-50">
          찾기
        </button>
      </form>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted">기준</span>
        <button
          type="button"
          onClick={useTripBase}
          aria-pressed={!myLocation}
          className={`rounded-full border px-2.5 py-1 ${!myLocation ? "border-brand-400 bg-brand-50 text-brand-700" : "border-line text-muted"}`}
        >
          🏨 여행 기준 위치
        </button>
        <button
          type="button"
          onClick={useMyLocation}
          aria-pressed={Boolean(myLocation)}
          disabled={busy === "locating"}
          className={`rounded-full border px-2.5 py-1 ${myLocation ? "border-brand-400 bg-brand-50 text-brand-700" : "border-line text-muted"} disabled:opacity-50`}
        >
          {busy === "locating" ? "위치 찾는 중…" : "📍 내 위치"}
        </button>
        <span className="ml-auto text-muted">반경</span>
        {RADII.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => changeRadius(r)}
            aria-pressed={radius === r}
            className={`rounded-full border px-2 py-1 ${radius === r ? "border-ink text-ink" : "border-line text-muted"}`}
          >
            {r}km
          </button>
        ))}
      </div>

      {problem && (
        <p role="alert" className="mt-3 text-xs text-amber-700">
          {problem}
        </p>
      )}
      <p role="status" className="sr-only">
        {busy === "channels" ? "유튜버를 찾는 중" : busy === "places" ? "영상에서 가게를 찾는 중" : ""}
      </p>

      {busy === "channels" && <p className="mt-3 text-xs text-muted">유튜버를 찾는 중…</p>}

      {/* 채널 고르기 */}
      {!channel && channels && (
        channels.length === 0 ? (
          <p className="mt-3 text-xs text-muted">그런 이름의 유튜버를 찾지 못했어요.</p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {channels.map((c) => (
              <li key={c.channelId}>
                <button
                  type="button"
                  onClick={() => void loadPlaces(c, center, radius)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-left transition hover:border-brand-300"
                >
                  {c.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element -- YouTube 가 준 채널 썸네일 주소를 그대로 쓴다(내려받아 다시 올리지 않는다)
                    <img src={c.thumbnail} alt="" className="h-9 w-9 shrink-0 rounded-full bg-paper-soft object-cover" />
                  ) : (
                    <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper-soft">📺</span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{c.title}</span>
                    {c.description && <span className="block truncate text-xs text-muted">{c.description}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      )}

      {/* 고른 채널의 가게 */}
      {channel && (
        <div className="mt-3">
          <button type="button" onClick={() => { seq.current++; setChannel(null); setResult(null); setBusy(null); }} className="text-xs text-muted underline-offset-2 hover:underline">
            ‹ 다른 유튜버
          </button>
          <h3 className="mt-1 text-sm font-bold text-ink">📺 {channel.title} 영상에 나온 곳</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-soft">
            영상 설명란에 적힌 가게를 모은 거예요. 유튜버의 추천·보증이 아니고, 폐업했거나 위치가 바뀌었을 수 있어요.
          </p>
          {busy === "places" && <p className="mt-3 text-xs text-muted">최근 영상 설명란에서 가게를 찾는 중… (처음엔 10초쯤 걸려요)</p>}
          {result && (
            <>
              <p className="mt-2 text-xs text-muted">
                최근 영상 {result.stats.videosScanned}개 · 가게 정보 {result.stats.candidates}곳 · {myLocation ? "내 위치" : "여행 기준 위치"}에서 {radius}km 안 <strong className="text-ink">{result.places.length}곳</strong>
                {result.stats.candidates > result.stats.lookedUp ? ` (많아서 ${result.stats.lookedUp}곳만 위치를 찾았어요)` : ""}
              </p>
              {result.places.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
                  {result.stats.candidates === 0
                    ? "이 유튜버의 최근 영상 설명란에는 가게 이름·주소가 적혀 있지 않아요."
                    : "근처에는 없어요. 반경을 넓히거나 기준 위치를 바꿔 보세요."}
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {result.places.map((p) => {
                    const done = existingPlaceIds.has(p.placeId) || added.has(p.placeId);
                    return (
                      <li key={p.placeId} className="rounded-xl bg-paper-soft px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <span aria-hidden>{EMOJI[p.category]}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-ink">{p.name}</span>
                            <span className="block truncate text-[11px] text-muted">
                              {km(p.distanceM)} · {p.address}
                            </span>
                          </span>
                          <button
                            type="button"
                            disabled={done}
                            onClick={() => take(p)}
                            aria-label={done ? `${p.name} 이미 Day${dayIndex}에 있음` : `${p.name} Day${dayIndex}에 담기`}
                            className="shrink-0 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-paper disabled:bg-transparent disabled:text-brand-700"
                          >
                            {done ? "담음 ✓" : "담기"}
                          </button>
                        </div>
                        {p.note && <p className="mt-1 text-[11px] text-amber-700">{p.note}</p>}
                        <ul className="mt-1 space-y-0.5">
                          {p.videos.map((v) => (
                            <li key={v.videoId} className="truncate text-[11px]">
                              <a
                                href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-brand-700 underline-offset-2 hover:underline"
                              >
                                ▶ {v.title || "영상 보기"}
                              </a>
                            </li>
                          ))}
                          {/* Google 장소 정보 출처 — 지도 없이 장소 이름·주소를 보여 줄 때는 출처를 붙인다 */}
                          <li className="text-[10px] text-muted-soft">
                            장소 정보 ·{" "}
                            {p.googleMapsUri ? (
                              <a href={p.googleMapsUri} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                                Google 지도
                              </a>
                            ) : (
                              "Google 지도"
                            )}
                          </li>
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
