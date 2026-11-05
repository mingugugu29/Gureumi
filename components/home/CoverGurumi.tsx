"use client";

// [표지] 표지 한가운데 서 있는 구르미 — 지금 시간의 하늘 아래. (2026-11-04 / 날씨 2026-11-05)
//
// 편집기 안의 `Companion` 과 뭐가 다른가
//   저쪽은 **말을 한다**(기분·날씨·D-day에 따라 한 줄). 여기는 **말하지 않는다.**
//   표지에서 제일 큰 글씨는 앱 이름과 소개 한 줄이어야 하는데, 캐릭터가 말풍선까지
//   달면 한 화면에 읽을 것이 셋이 되어 셋 다 안 읽힌다.
//   그래서 여기 구르미는 **그림이고, 눌리면 반응만 한다.**
//
// 🌤️ 시간은 **해의 색과 높이**가 말한다 — 낮은 흰노랑이 높이, 새벽·노을은 주황이 낮게,
//   밤은 달과 별. (하늘 면을 걷어낸 뒤로 시간을 말하는 수단은 이것뿐이다 — stage.ts)
//   표지에는 여행도 날짜도 없어서 **날씨를 알 방법이 원래 없다.** 알려면 위치 권한을
//   물어야 하는데, 첫 화면에서 묻는 건 대개 거부당하고 한 번 거부되면 브라우저가
//   다시 묻지 않는다(그래서 지도에서도 버튼을 기다린다 — `useMyLocation`).
//   시간은 아무에게도 묻지 않고 알 수 있어서 바탕을 맡겼다.
//
// 🌧️ 날씨는 **이미 위치를 허용해 둔 브라우저에서만** 얹힌다.
//   `useMyLocation` 은 허용된 적 없으면 조용히 가만히 있는다 — 표지가 권한 창을
//   띄우는 일은 없다. 알면 보여주고 모르면 시간만 보여준다. 지어내지 않는다.
import { useEffect, useRef, useState } from "react";
import GurumiStage from "@/components/companion/GurumiStage";
import {
  DAYPART_LABEL,
  currentDaypart,
  isSleepyHour,
  type Daypart,
} from "@/modules/companion/daypart";
import {
  WEATHER_LABEL,
  coverLayer,
  orbHeightFor,
  orbToneFor,
  propFor,
} from "@/modules/companion/stage";
import { useMyLocation } from "@/modules/map/useMyLocation";
import { useWeather } from "@/modules/weather/useWeather";
import { todayLocal } from "@/modules/companion/mood";

export default function CoverGurumi() {
  /** 눌렸을 때 잠깐 튄다. 표지는 머무는 화면이라 누를 사람이 반드시 있다. */
  const [hopping, setHopping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * 시간대. **서버에서 정하지 않는다** — 서버 시간은 보는 사람 시간이 아니고,
   *   서버가 "낮"이라고 그려 둔 HTML 위에 브라우저가 "밤"을 덮으면 깜빡인다.
   *   그래서 첫 그림은 시간을 모르는 상태(`null`)로 두고, 붙은 뒤에 정한다.
   */
  const [daypart, setDaypart] = useState<Daypart | null>(null);

  useEffect(() => {
    setDaypart(currentDaypart());
    // 표지에 오래 머무는 사람(또는 자정을 넘기는 사람)을 위해 가끔 다시 본다.
    const id = setInterval(() => setDaypart(currentDaypart()), 5 * 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // 위치 — **묻지 않는다.** 이미 허용된 브라우저에서만 값이 들어온다(머리말 참고).
  const me = useMyLocation();
  const today = todayLocal();
  const weather = useWeather(me.position, me.position ? [today] : []);
  const condition = weather.byDate.get(today)?.condition ?? null;

  function hop() {
    setHopping(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setHopping(false), 1100);
  }

  // 시간을 아직 모르는 첫 그림은 낮으로 둔다 — 서버와 브라우저의 첫 HTML 이 같아야
  //   하이드레이션 경고가 안 난다. 붙는 즉시 진짜 시간으로 바뀐다.
  const part = daypart ?? "afternoon";

  /**
   * 기분. 표지는 할 일이 없으니 날짜로 정할 게 없고, **시간**으로 정한다 —
   *   밤·새벽엔 졸고 낮엔 웃는다. 날씨가 궂으면 거기에 맞춘다.
   */
  const mood =
    hopping
      ? "delighted"
      : condition === "rain" || condition === "shower" || condition === "sleet"
        ? "rainy"
        : isSleepyHour(part)
          ? "sleepy"
          : "delighted";

  const label = `${DAYPART_LABEL[part]}의 구르미${
    condition ? ` — ${WEATHER_LABEL[condition]}` : ""
  }`;

  return (
    <button
      type="button"
      onClick={hop}
      aria-label="구르미"
      className="cover-bob mx-auto block rounded-[28%] transition active:scale-95"
    >
      <GurumiStage
        layer={coverLayer(part, condition)}
        mood={mood}
        prop={propFor(condition)}
        orbTone={orbToneFor(part)}
        orbHeight={orbHeightFor(part)}
        star
        hop={hopping}
        label={label}
        className={[
          // vmin 으로 재는 이유: 표지는 **한 화면 안에** 다 들어가야 한다. px 로 박으면
          //   낮은 폰(세로 650px 쯤)에서 캐릭터가 버튼을 화면 밖으로 밀어낸다.
          "h-[30vmin] w-[30vmin] max-h-44 max-w-44 min-h-28 min-w-28",
          "drop-shadow-[0_12px_28px_rgba(122,60,187,0.28)]",
        ].join(" ")}
      />

      <style jsx>{`
        /* 가만히 있어도 숨 쉬듯 뜬다. 표지는 움직임이 이것 하나뿐이라 느리게 둔다 —
           빠르면 읽어야 할 글자 옆에서 자꾸 눈이 끌린다. */
        .cover-bob {
          animation: cover-bob 4s ease-in-out infinite;
        }
        @keyframes cover-bob {
          0%,
          100% {
            transform: translateY(0);
          }
          50% {
            transform: translateY(-6px);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .cover-bob {
            animation: none;
          }
        }
      `}</style>
    </button>
  );
}
