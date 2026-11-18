"use client";

// [날씨] 지도 **위에** 내리는 비·눈. (W4 — 오너가 부탁한 이스터에그)
//
// "비가 오면 지도에서도 비 오고, 눈 오면 눈 오고" — 2026-11-02 오너.
//
// WeatherScene(화면 배경)과 뭐가 다른가
//   · 배경은 `fixed` 로 화면 전체, 이건 `absolute` 로 **지도 상자 안**이다.
//   · 색(MAP_WASH)만 다르고 내리는 것(빗방울·눈송이)은 **완전히 같은 정의**를 쓴다.
//   · 무엇을 그릴지는 둘 다 `modules/weather/scene.ts` 한 곳을 본다.
//
// ⚠️ 2026-11-04 — 연출이 지도를 가리던 것을 걷어냈다 (오너 지적)
//   세 겹이 겹쳐서 지도가 안 보였다: ① 진한 워시(맨 위 alpha 0.42~0.46)
//   ② 틈 없이 이어지는 빗살 ③ 아래쪽 고임 그라데이션. 셋 다 각자는 옅은데
//   합쳐 놓으니 먹색 유리였다. 이제 ①은 상한 0.18(scene.ts), ②는 **떨어지는 물방울**,
//   ③은 거의 안 보이는 선까지 내렸다. 지도가 먼저 보이고 비는 그 위에 얹힌다.
//
// 지키는 것
//   · `pointer-events-none` — 지도를 끌고 확대하는 걸 막으면 안 된다. 연출이 기능을 가리면 실패다.
//   · `prefers-reduced-motion` — 움직임에 민감한 사람에게 비를 내리지 않는다.
//   · 날씨를 모르면 **아무것도 그리지 않는다**(지어내지 않는다).
import type { WeatherCondition } from "@/types";
import {
  MAP_WASH,
  MAP_WEATHER_QUIP,
  RAIN_DROPS,
  SNOW_FLAKES,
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

      {/* 방울의 모양·간격은 scene.ts, 떨어지는 동작만 아래 클래스가 맡는다 */}
      {falling === "rain" && (
        <div
          className="map-rain absolute inset-0"
          style={{
            backgroundImage: RAIN_DROPS.image,
            backgroundSize: RAIN_DROPS.size,
            backgroundPosition: RAIN_DROPS.position,
          }}
        />
      )}
      {falling === "snow" && (
        <div
          className="map-snow absolute inset-0"
          style={{
            backgroundImage: SNOW_FLAKES.image,
            backgroundSize: SNOW_FLAKES.size,
            backgroundPosition: SNOW_FLAKES.position,
          }}
        />
      )}

      {/* 비 올 때 지도 아래쪽이 살짝 가라앉는 느낌. 0.22 였던 것을 0.06 으로 내렸다 —
          원래 의도는 "비가 허공에 뜨지 않게"였는데, 지도 아래 1/3 을 먹색으로 덮고 있었다.
          이 정도면 의도는 남고 도로는 보인다. */}
      {falling === "rain" && (
        <div className="absolute inset-x-0 bottom-0 h-1/4 bg-[linear-gradient(to_top,rgba(40,52,76,0.06),transparent)]" />
      )}

      {showQuip && quip && (
        // 위쪽 가운데에 둔다. 아래는 Google 로고·저작권(가리면 약관 위반)과 내 위치 버튼 자리라
        //   폰 폭에서 버튼과 겹쳤다(2026-11-18 오너). 한마디는 Day 하나일 때만 떠서 범례(여러 Day)와도 안 겹친다.
        <div className="absolute left-1/2 top-3 max-w-[calc(100%-1.5rem)] -translate-x-1/2 truncate rounded-full bg-surface/85 px-3 py-1 text-[11px] font-medium text-ink shadow-soft backdrop-blur">
          {quip}
        </div>
      )}

      <style jsx>{`
        /* 떨어지는 동작만 여기 있다. 겹마다 내려가는 거리가 달라서(travel) 속도가 다르고,
           그 차이가 깊이를 만든다. 거리는 타일 높이와 같아야 이어진다(scene.ts 주석). */
        .map-rain {
          animation: map-rain-fall 1.1s linear infinite;
        }

        .map-snow {
          animation: map-snow-fall 9s linear infinite;
        }

        @keyframes map-rain-fall {
          from {
            background-position-y: 0, 0, 0;
          }
          to {
            background-position-y: ${RAIN_DROPS.travel};
          }
        }

        @keyframes map-snow-fall {
          from {
            background-position-y: 0, 0, 0;
          }
          to {
            background-position-y: ${SNOW_FLAKES.travel};
          }
        }

        /* 움직임에 민감한 사람에게는 내리지 않는다. 멈춘 방울은 더 옅게 둔다 —
           안 움직이는 점은 비로 안 읽히고 지도 위 먼지처럼 보인다. */
        @media (prefers-reduced-motion: reduce) {
          .map-rain,
          .map-snow {
            animation: none;
            opacity: 0.4;
          }
        }
      `}</style>
    </div>
  );
}
