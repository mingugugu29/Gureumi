"use client";

// [여행루트] 지도 — 숙소 마커 + Day별 번호 핀 + 연결선 + 내 위치(구르미). (V3 / V3-c / V6-d)
//
// groups 로 여러 Day를 한꺼번에 그릴 수 있다.
//   Day 하나만 보기 = groups 길이 1, 전체 보기 = Day 전부.
//   Day마다 색이 달라 어느 날 동선인지 한눈에 구분된다.
import { Loader2, LocateFixed } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { LatLng, Stop, WeatherCondition } from "@/types";
import { loadGoogleMaps } from "@/modules/map/loader";
import {
  MAP_AUTH_FAILURE_MESSAGE,
  onMapAuthFailure,
} from "@/modules/map/authFailure";
import {
  buildBaseContent,
  buildMeContent,
  buildNumberedPin,
  dayColor,
} from "@/modules/map/tripMarkers";
import {
  canRetry,
  geoStatusText,
  isFarFromTrip,
} from "@/modules/map/geolocation";
import { useMyLocation } from "@/modules/map/useMyLocation";
import { haversineM } from "@/modules/geo/distance";
import { sortStops } from "@/modules/trip/reorder";
import MapWeather from "./MapWeather";

export interface TripMapGroup {
  dayId: string;
  dayIndex: number;
  stops: Stop[];
}

export interface TripMapProps {
  base: LatLng;
  groups: TripMapGroup[];
  highlightedStopId?: string | null;
  onMarkerClick?: (stopId: string) => void;
  /**
   * 지금 보고 있는 날의 날씨. 있으면 **지도 위에도 비·눈이 내린다**(W4 이스터에그).
   * 모르면 null — 지어내지 않는다.
   */
  weather?: WeatherCondition | null;
  /** 전체 보기처럼 Day 가 여럿이면 "어느 날 얘기인지" 모호해 구석 한마디를 끈다. */
  weatherQuip?: boolean;
}

type LoadStatus = "loading" | "ready" | "error";

export default function TripMap({
  base,
  groups,
  highlightedStopId,
  onMarkerClick,
  weather = null,
  weatherQuip = true,
}: TripMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const baseMarkerRef =
    useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const stopMarkersRef = useRef<
    Map<string, google.maps.marker.AdvancedMarkerElement>
  >(new Map());
  const linesRef = useRef<Map<string, google.maps.Polyline>>(new Map());
  /** 내 위치 마커(구르미). 위치를 받기 전에는 만들지 않는다. */
  const meMarkerRef =
    useRef<google.maps.marker.AdvancedMarkerElement | null>(null);

  const onMarkerClickRef = useRef(onMarkerClick);
  onMarkerClickRef.current = onMarkerClick;

  const [status, setStatus] = useState<LoadStatus>("loading");
  const [errorMsg, setErrorMsg] = useState("");

  // 키가 거부되면 로드는 성공해도 지도가 안 그려진다 → 눈에 보이게 알린다.
  useEffect(
    () =>
      onMapAuthFailure(() => {
        setErrorMsg(MAP_AUTH_FAILURE_MESSAGE);
        setStatus("error");
      }),
    [],
  );

  // 지도 1회 초기화
  useEffect(() => {
    let cancelled = false;
    loadGoogleMaps()
      .then((mapConfig) => {
        if (cancelled || !containerRef.current) return;
        mapRef.current = new google.maps.Map(containerRef.current, {
          center: base,
          zoom: 15,
          mapId: mapConfig.mapId,
          clickableIcons: false,
          mapTypeControl: false,
          streetViewControl: false,
          // 오른쪽 아래 확대·이동 버튼(▾)이 "내 위치 보기" 뒤에 깔렸다(2026-11-18 오너 지적 화면).
          //   폰은 두 손가락으로 확대하니 끈다 — 지도 오른쪽 아래는 내 위치 버튼 자리.
          cameraControl: false,
        });
        setStatus("ready");
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setErrorMsg(err.message);
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 숙소 마커
  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready") return;
    if (!baseMarkerRef.current) {
      baseMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
        map,
        content: buildBaseContent(),
        title: "숙소",
        zIndex: 1000, // 번호핀보다 항상 위
      });
    }
    baseMarkerRef.current.position = base;
  }, [base, status]);

  // 내 위치 — 구르미를 세운다. (V6-d)
  //   위치가 없으면 마커 자체가 없다. "모르면 그리지 않는다"는 날씨와 같은 규칙이다.
  const me = useMyLocation();
  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready") return;

    if (!me.position) {
      if (meMarkerRef.current) {
        meMarkerRef.current.map = null;
        meMarkerRef.current = null;
      }
      return;
    }

    if (!meMarkerRef.current) {
      meMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
        map,
        content: buildMeContent(),
        title: "내 위치",
        zIndex: 1001, // 숙소보다도 위 — 가장 "지금"인 정보다
      });
    }
    meMarkerRef.current.position = me.position;
  }, [me.position, status]);

  /** 내가 여행지에서 멀리 있나 — 멀면 버튼을 눌러도 화면을 끌고 가지 않는다(이유는 geolocation.ts). */
  const farFromTrip = me.position
    ? isFarFromTrip(haversineM(me.position, base))
    : false;

  /** 내 위치 버튼 — 없으면 묻고, 있으면 그리로 옮긴다. */
  function handleMeClick() {
    if (!me.position) {
      me.request();
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    // 직접 누른 건 명시적 요청이다 — 멀어도 간다(자동일 때만 안 간다).
    map.panTo(me.position);
    map.setZoom(Math.max(map.getZoom() ?? 15, 15));
  }

  // Day별 핀 + 연결선 + 화면 맞춤
  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready") return;

    const markers = stopMarkersRef.current;
    const lines = linesRef.current;
    const liveStopIds = new Set<string>();
    const liveDayIds = new Set(groups.map((g) => g.dayId));
    const allPoints: LatLng[] = [base];

    for (const group of groups) {
      const sorted = sortStops(group.stops);

      sorted.forEach((stop, idx) => {
        liveStopIds.add(stop.id);
        const order = idx + 1;
        const isHi = stop.id === highlightedStopId;
        let marker = markers.get(stop.id);
        if (!marker) {
          marker = new google.maps.marker.AdvancedMarkerElement({
            map,
            gmpClickable: true,
          });
          marker.addListener("gmp-click", () =>
            onMarkerClickRef.current?.(stop.id),
          );
          markers.set(stop.id, marker);
        }
        marker.position = stop.place.location;
        marker.title = `Day${group.dayIndex} ${order}. ${stop.place.name ?? ""}`;
        marker.zIndex = isHi ? 999 : order;
        marker.content = buildNumberedPin(order, group.dayIndex, isHi);
        allPoints.push(stop.place.location);
      });

      // 숙소 → 1 → 2 … (Day 색)
      const path: LatLng[] = [base, ...sorted.map((s) => s.place.location)];
      let line = lines.get(group.dayId);
      if (!line) {
        line = new google.maps.Polyline({ map, geodesic: true, strokeWeight: 3 });
        lines.set(group.dayId, line);
      }
      line.setOptions({
        strokeColor: dayColor(group.dayIndex).base,
        strokeOpacity: 0.55,
      });
      line.setPath(sorted.length > 0 ? path : []);
    }

    // 사라진 핀/선 정리
    for (const [id, marker] of markers) {
      if (!liveStopIds.has(id)) {
        marker.map = null;
        markers.delete(id);
      }
    }
    for (const [dayId, line] of lines) {
      if (!liveDayIds.has(dayId)) {
        line.setMap(null);
        lines.delete(dayId);
      }
    }

    if (allPoints.length > 1) {
      const bounds = new google.maps.LatLngBounds();
      allPoints.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, 64);
    }
  }, [groups, base, highlightedStopId, status]);

  return (
    <div className="relative h-full min-h-[320px] w-full overflow-hidden rounded-2xl border border-line shadow-soft">
      <div ref={containerRef} data-testid="trip-map-canvas" className="absolute inset-0" />

      {/* 날씨 — 지도가 떠 있을 때만. 로딩/오류 화면 위에 비가 내리면 그냥 고장난 화면이다. */}
      {status === "ready" && (
        <MapWeather condition={weather} showQuip={weatherQuip} />
      )}

      {/* 범례 — 전체 보기일 때 어느 색이 며칠인지 */}
      {status === "ready" && groups.length > 1 && (
        <div className="pointer-events-none absolute left-3 top-3 z-[2] flex flex-wrap gap-1.5 rounded-xl bg-surface/90 px-2.5 py-2 shadow-soft backdrop-blur">
          <span className="flex items-center gap-1 text-[11px] font-medium text-ink">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-ink" />
            숙소
          </span>
          {groups.map((g) => (
            <span
              key={g.dayId}
              className="flex items-center gap-1 text-[11px] font-medium text-muted"
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ background: dayColor(g.dayIndex).base }}
              />
              Day{g.dayIndex}
            </span>
          ))}
        </div>
      )}

      {/* 내 위치 — 지도 맨 아래 줄(구글 로고·저작권)을 피해 한 칸 올려 둔다. */}
      {status === "ready" && (
        <div className="absolute bottom-9 right-3 z-[2] flex flex-col items-end gap-1.5">
          {geoStatusText(me.status) && (
            <p className="max-w-[220px] rounded-xl bg-surface/95 px-2.5 py-1.5 text-right text-[11px] leading-snug text-muted shadow-soft backdrop-blur">
              {geoStatusText(me.status)}
            </p>
          )}
          {/* 멀리 있다는 사실은 마커가 안 보이는 이유라서 말해 준다 — 안 그러면 고장으로 본다. */}
          {farFromTrip && (
            <p className="max-w-[220px] rounded-xl bg-surface/95 px-2.5 py-1.5 text-right text-[11px] leading-snug text-muted shadow-soft backdrop-blur">
              지금 여행지에서 멀리 있어요 — 눌러서 내 위치로 가 볼 수 있어요
            </p>
          )}
          <button
            type="button"
            onClick={handleMeClick}
            disabled={!me.position && !canRetry(me.status)}
            aria-label={me.position ? "내 위치로 이동" : "내 위치 보기"}
            className="flex items-center gap-1.5 rounded-full bg-surface/95 px-3 py-2 text-xs font-semibold text-ink shadow-soft backdrop-blur transition hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {me.status === "asking" ? <Loader2 aria-hidden size={14} strokeWidth={1.75} className="animate-spin" /> : <LocateFixed aria-hidden size={14} strokeWidth={1.75} />}
            {me.position ? "내 위치" : "내 위치 보기"}
          </button>
        </div>
      )}

      {status !== "ready" && (
        <div className="absolute inset-0 flex items-center justify-center bg-paper-soft p-4 text-center text-sm">
          {status === "loading" ? (
            <span className="text-muted-soft">지도를 불러오는 중…</span>
          ) : (
            <span className="text-amber-700 dark:text-amber-300">
              지도를 표시할 수 없습니다.
              <br />
              <span className="text-xs text-muted">{errorMsg}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
