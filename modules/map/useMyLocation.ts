"use client";

// [지도] 내 위치를 받아 오는 훅. (V6-d)
//
// 태도 (useTripTravel·useWeather 와 같다)
//   위치는 **없어도 앱이 돌아가는 값**이다. 실패는 오류가 아니라 "마커가 없음"이고,
//   화면은 조용히 그 전 상태를 유지한다. 그래서 던지지 않고 상태로만 알린다.
//
// 🔒 **자동으로 묻지 않는다.** 페이지를 열자마자 권한 창을 띄우는 앱은 대부분 거부당하고,
//    한 번 거부되면 버튼을 눌러도 브라우저가 다시 묻지 않는다(한 번뿐인 기회를 날린다).
//    이미 허용해 둔 브라우저에서만 조용히 따라가고, 아니면 버튼을 기다린다.
import { useCallback, useEffect, useRef, useState } from "react";
import type { LatLng } from "@/types";
import { statusFromErrorCode, type GeoStatus } from "./geolocation";

export interface MyLocation {
  position: LatLng | null;
  /** 위치 정확도(m). 모르면 null. */
  accuracyM: number | null;
  status: GeoStatus;
  /** 사용자가 버튼을 눌렀을 때 — 권한을 묻고 따라가기 시작한다. */
  request: () => void;
}

const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  // 10초를 넘기면 사용자는 이미 고장으로 본다. 그 전에 "못 찾았다"고 말하는 게 낫다.
  timeout: 10_000,
  // 1분 안의 값이면 그대로 쓴다 — 매번 GPS 를 깨우면 폰 배터리만 먹는다.
  maximumAge: 60_000,
};

export function useMyLocation(): MyLocation {
  const [position, setPosition] = useState<LatLng | null>(null);
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const [status, setStatus] = useState<GeoStatus>("idle");
  const watchIdRef = useRef<number | null>(null);

  const start = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unsupported");
      return;
    }
    // 이미 따라가는 중이면 또 걸지 않는다 — watch 가 쌓이면 배터리만 먹는다.
    if (watchIdRef.current != null) return;

    setStatus((prev) => (prev === "watching" ? prev : "asking"));
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setAccuracyM(
          Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
        );
        setStatus("watching");
      },
      (err) => {
        setStatus(statusFromErrorCode(err.code));
        // 거부/실패면 watch 를 놓아 준다 — 붙잡고 있어도 값이 오지 않는다.
        if (watchIdRef.current != null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
      },
      WATCH_OPTIONS,
    );
  }, []);

  // 이미 허용해 둔 브라우저에서만 알아서 시작한다(위 머리말의 이유).
  //   Permissions API 가 없는 브라우저(사파리 구버전 등)에서는 그냥 버튼을 기다린다 —
  //   없다고 해서 무턱대고 물어보면 위에 적은 "한 번뿐인 기회"를 날리는 것과 같다.
  useEffect(() => {
    let cancelled = false;
    if (typeof navigator === "undefined") return;
    if (!navigator.geolocation) {
      setStatus("unsupported");
      return;
    }
    navigator.permissions
      ?.query({ name: "geolocation" as PermissionName })
      .then((res) => {
        if (cancelled) return;
        if (res.state === "granted") start();
        else if (res.state === "denied") setStatus("denied");
      })
      .catch(() => {
        /* Permissions API 가 없거나 막혔다 — 버튼을 기다린다 */
      });
    return () => {
      cancelled = true;
    };
  }, [start]);

  // 화면을 떠날 때 watch 를 반드시 놓는다(안 놓으면 뒤에서 계속 GPS 가 돈다).
  useEffect(
    () => () => {
      if (watchIdRef.current != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    },
    [],
  );

  return { position, accuracyM, status, request: start };
}
