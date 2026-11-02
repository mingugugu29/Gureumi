"use client";

// [날씨] 날씨에 따라 화면 분위기를 바꾸는 오버레이. (W1)
//
// 원칙:
//   · 내용 위에 깔리되 클릭을 가로채지 않는다(pointer-events: none).
//   · 글자 대비를 해치지 않도록 아주 옅게만 깐다.
//   · prefers-reduced-motion 을 존중한다 — 움직임에 민감한 사용자에게 비가 내리면 안 된다.
//
// 🆕 무엇을 그릴지(색·내리는 것)는 `modules/weather/scene.ts` 한 곳에 있다 —
//   지도 위 연출(MapWeather)과 **같은 정의**를 써야 비 색이 둘로 갈라지지 않는다.
import type { WeatherCondition } from "@/types";
import { WEATHER_WASH, fallingKind } from "@/modules/weather/scene";

export interface WeatherSceneProps {
  condition: WeatherCondition | null;
}

export default function WeatherScene({ condition }: WeatherSceneProps) {
  if (!condition) return null;
  const falling = fallingKind(condition);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute inset-0" style={{ background: WEATHER_WASH[condition] }} />

      {falling === "rain" && (
        <div className="weather-rain absolute inset-0" />
      )}
      {falling === "snow" && (
        <div className="weather-snow absolute inset-0" />
      )}

      <style jsx>{`
        /* 빗줄기 — 기울어진 선을 반복 배경으로 깔고 아래로 흘린다 */
        .weather-rain {
          background-image: repeating-linear-gradient(
            104deg,
            rgba(148, 163, 184, 0) 0px,
            rgba(148, 163, 184, 0) 12px,
            rgba(100, 116, 139, 0.28) 12px,
            rgba(100, 116, 139, 0.28) 13px
          );
          background-size: 120px 120px;
          animation: weather-fall 0.6s linear infinite;
        }

        /* 눈 — 점을 두 겹으로 깔고 느리게 내린다 */
        .weather-snow {
          background-image:
            radial-gradient(rgba(255, 255, 255, 0.9) 1.6px, transparent 1.7px),
            radial-gradient(rgba(255, 255, 255, 0.65) 1.2px, transparent 1.3px);
          background-size: 90px 90px, 140px 140px;
          background-position: 0 0, 40px 60px;
          animation: weather-fall 6s linear infinite;
        }

        @keyframes weather-fall {
          from {
            background-position-y: 0, 0;
          }
          to {
            background-position-y: 120px, 190px;
          }
        }

        /* 움직임에 민감한 사용자에게는 내리지 않게 한다 */
        @media (prefers-reduced-motion: reduce) {
          .weather-rain,
          .weather-snow {
            animation: none;
            opacity: 0.5;
          }
        }
      `}</style>
    </div>
  );
}
