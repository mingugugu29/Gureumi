"use client";

// [날씨] 지도 **위에** 내리는 비·눈. (W4 — 오너가 부탁한 이스터에그)
//
// "비가 오면 지도에서도 비 오고, 눈 오면 눈 오고" — 2026-11-02 오너.
//
// WeatherScene(화면 배경)과 뭐가 다른가
//   · 배경은 `fixed` 로 화면 전체, 이건 `absolute` 로 **지도 상자 안**이다.
//   · 배경은 글자 뒤라 아주 옅게 깔지만, 지도는 흰 타일이라 그 농도로는 아무 일도 안 일어난다.
//     그래서 MAP_WASH 가 더 진하다. 대신 **지명이 읽히는 선**을 넘지 않는다.
//   · 무엇을 그릴지는 둘 다 `modules/weather/scene.ts` 한 곳을 본다.
//
// 지키는 것
//   · `pointer-events-none` — 지도를 끌고 확대하는 걸 막으면 안 된다. 연출이 기능을 가리면 실패다.
//   · `prefers-reduced-motion` — 움직임에 민감한 사람에게 비를 내리지 않는다.
//   · 날씨를 모르면 **아무것도 그리지 않는다**(지어내지 않는다).
import type { WeatherCondition } from "@/types";
import {
  MAP_WASH,
  MAP_WEATHER_QUIP,
  fallingKind,
} from "@/modules/weather/scene";

export interface MapWeatherProps {
  condition: WeatherCondition | null;
  /** 구석 한마디를 띄울지. 전체 보기처럼 Day 가 여럿이면 어느 날인지 모호해 끈다. */
  showQuip?: boolean;
}

export default function MapWeather({
  condition,
  showQuip = true,
}: MapWeatherProps) {
  if (!condition) return null;
  const falling = fallingKind(condition);
  const quip = MAP_WEATHER_QUIP[condition];

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[1]">
      <div
        className="absolute inset-0"
        style={{ background: MAP_WASH[condition] }}
      />

      {falling === "rain" && <div className="map-rain absolute inset-0" />}
      {falling === "snow" && <div className="map-snow absolute inset-0" />}

      {/* 비 올 때 지도 아래쪽에 고이는 느낌 — 한 겹이면 비가 허공에 뜬 것처럼 보인다 */}
      {falling === "rain" && (
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-[linear-gradient(to_top,rgba(40,52,76,0.22),transparent)]" />
      )}

      {showQuip && quip && (
        // bottom-3 이 아니라 9 인 이유: 지도 맨 아래 줄은 Google 로고와 저작권 표시 자리다.
        //   가리면 안 된다(Maps 약관). 우리 장식이 남의 필수 표시를 덮지 않게 한 칸 올렸다.
        <div className="absolute bottom-9 left-1/2 -translate-x-1/2 rounded-full bg-white/85 px-3 py-1 text-[11px] font-medium text-ink shadow-soft backdrop-blur">
          {quip}
        </div>
      )}

      <style jsx>{`
        /* 빗줄기 — 두 겹으로 깔고 속도를 달리해 깊이를 만든다.
           한 겹이면 벽지처럼 평평해 보인다(배경 WeatherScene 은 옅어서 한 겹으로 충분하다). */
        .map-rain {
          background-image:
            repeating-linear-gradient(
              102deg,
              rgba(226, 238, 255, 0) 0px,
              rgba(226, 238, 255, 0) 9px,
              rgba(226, 238, 255, 0.55) 9px,
              rgba(226, 238, 255, 0.55) 10px
            ),
            repeating-linear-gradient(
              106deg,
              rgba(170, 196, 232, 0) 0px,
              rgba(170, 196, 232, 0) 17px,
              rgba(170, 196, 232, 0.4) 17px,
              rgba(170, 196, 232, 0.4) 18px
            );
          background-size:
            110px 110px,
            180px 180px;
          animation: map-fall 0.55s linear infinite;
        }

        /* 눈 — 크기가 다른 점 세 겹. 느리게 내려야 눈처럼 보인다. */
        .map-snow {
          background-image:
            radial-gradient(rgba(255, 255, 255, 0.95) 2px, transparent 2.2px),
            radial-gradient(rgba(255, 255, 255, 0.8) 1.5px, transparent 1.7px),
            radial-gradient(rgba(255, 255, 255, 0.6) 1px, transparent 1.2px);
          background-size:
            100px 100px,
            150px 150px,
            70px 70px;
          background-position:
            0 0,
            40px 60px,
            70px 20px;
          animation: map-fall 7s linear infinite;
        }

        @keyframes map-fall {
          from {
            background-position-y: 0, 0, 0;
          }
          to {
            background-position-y: 110px, 190px, 150px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .map-rain,
          .map-snow {
            animation: none;
            opacity: 0.55;
          }
        }
      `}</style>
    </div>
  );
}
