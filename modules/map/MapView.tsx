"use client";

// [지도표시] Maps JS API 래퍼(핀/원/하이라이트). (Step 2)
// 브라우저용 도메인제한 키 사용 — 값은 loadGoogleMaps()가 런타임에 해석한다.
import { useEffect, useRef, useState } from "react";
import type { LatLng, Place } from "@/types";
import { loadGoogleMaps } from "./loader";
import {
  MAP_AUTH_FAILURE_MESSAGE,
  onMapAuthFailure,
} from "./authFailure";
import {
  ANCHOR_MARKER,
  CATEGORY_MARKER,
  buildAnchorContent,
  buildPlaceContent,
  positionToLatLng,
} from "./markers";

/** 시작 지역 기본 중심 — 성수(성수역·카페거리 인근). §12 시작 도시 확정. */
const DEFAULT_CENTER: LatLng = { lat: 37.5447, lng: 127.0557 };

export interface MapViewProps {
  anchor: LatLng | null;
  radiusM: number;
  places?: Place[];
  highlightedPlaceId?: string | null;
  /** false면 숙소 핀 드래그·지도클릭으로 위치 변경 불가(공유/읽기전용 뷰). 기본 true. */
  interactive?: boolean;
  onAnchorChange?: (loc: LatLng) => void;
  onMarkerClick?: (placeId: string) => void;
}

type LoadStatus = "loading" | "ready" | "error";

export default function MapView({
  anchor,
  radiusM,
  places = [],
  highlightedPlaceId,
  interactive = true,
  onAnchorChange,
  onMarkerClick,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const anchorMarkerRef =
    useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const placeMarkersRef = useRef<
    Map<string, google.maps.marker.AdvancedMarkerElement>
  >(new Map());

  // 최신 콜백을 ref로 유지(이벤트 리스너 stale closure 방지)
  const onAnchorChangeRef = useRef(onAnchorChange);
  onAnchorChangeRef.current = onAnchorChange;
  const onMarkerClickRef = useRef(onMarkerClick);
  onMarkerClickRef.current = onMarkerClick;
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;

  const [status, setStatus] = useState<LoadStatus>("loading");
  const [errorMsg, setErrorMsg] = useState<string>("");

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
        const map = new google.maps.Map(containerRef.current, {
          center: anchor ?? DEFAULT_CENTER,
          zoom: 14,
          mapId: mapConfig.mapId, // AdvancedMarkerElement 렌더에 필요
          // 다크 모드면 벡터 지도를 어두운 색으로(클라우드 스타일이 따로 있으면 그쪽이 우선일 수 있다)
          colorScheme: document.documentElement.classList.contains("dark")
            ? google.maps.ColorScheme.DARK
            : google.maps.ColorScheme.LIGHT,
          clickableIcons: false,
          mapTypeControl: false,
          streetViewControl: false,
        });
        map.addListener("click", (e: google.maps.MapMouseEvent) => {
          if (!interactiveRef.current) return;
          if (e.latLng) {
            onAnchorChangeRef.current?.({
              lat: e.latLng.lat(),
              lng: e.latLng.lng(),
            });
          }
        });
        mapRef.current = map;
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

  // 숙소 핀 + 반경 원 갱신
  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready" || !anchor) return;

    if (!anchorMarkerRef.current) {
      const marker = new google.maps.marker.AdvancedMarkerElement({
        map,
        gmpDraggable: interactiveRef.current,
        content: buildAnchorContent(),
        title: ANCHOR_MARKER.labelKo,
      });
      marker.addListener("dragend", () => {
        if (!interactiveRef.current) return;
        const loc = positionToLatLng(marker.position);
        if (loc) onAnchorChangeRef.current?.(loc);
      });
      anchorMarkerRef.current = marker;
    }
    anchorMarkerRef.current.gmpDraggable = interactiveRef.current;
    anchorMarkerRef.current.position = anchor;

    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        fillColor: "#A86BE8",
        fillOpacity: 0.08,
        strokeColor: "#A86BE8",
        strokeOpacity: 0.4,
        strokeWeight: 1,
      });
    }
    circleRef.current.setCenter(anchor);
    circleRef.current.setRadius(radiusM);

    map.panTo(anchor);
  }, [anchor, radiusM, status]);

  // 장소 핀 + 하이라이트 갱신 (코스 결과 단계에서 사용; Step 5)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready") return;

    const existing = placeMarkersRef.current;
    const nextIds = new Set(places.map((p) => p.placeId));

    // 제거된 핀 정리
    for (const [id, marker] of existing) {
      if (!nextIds.has(id)) {
        marker.map = null;
        existing.delete(id);
      }
    }

    // 추가/갱신
    for (const place of places) {
      const meta = CATEGORY_MARKER[place.category];
      const isHi = place.placeId === highlightedPlaceId;
      let marker = existing.get(place.placeId);
      if (!marker) {
        marker = new google.maps.marker.AdvancedMarkerElement({
          map,
          gmpClickable: true,
          title: place.name ?? meta.labelKo,
        });
        marker.addListener("gmp-click", () =>
          onMarkerClickRef.current?.(place.placeId),
        );
        existing.set(place.placeId, marker);
      }
      marker.position = place.location;
      marker.zIndex = isHi ? 999 : meta.order;
      // 하이라이트 표현: PinElement 재생성(강조 색/스케일). BOUNCE 애니메이션 대체.
      marker.content = buildPlaceContent(meta.order, isHi);
    }
  }, [places, highlightedPlaceId, status]);

  return (
    <div className="relative h-full min-h-[320px] w-full overflow-hidden rounded-2xl border border-line shadow-soft">
      <div ref={containerRef} className="h-full w-full" />
      {status !== "ready" && (
        <div className="absolute inset-0 flex items-center justify-center bg-paper-soft p-4 text-center text-sm">
          {status === "loading" ? (
            <span className="text-muted-soft">🗺️ 지도를 불러오는 중…</span>
          ) : (
            <span className="text-amber-700">
              🗺️ 지도를 표시할 수 없습니다.
              <br />
              <span className="text-xs text-muted">{errorMsg}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
