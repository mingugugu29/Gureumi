"use client";

// [동행] 구르미 + 그 둘레에 떠 있는 날씨. (2026-11-05 오너 지시)
//
// 오너: *"구르미의 배경이 변하는 거야. 비 오면 우산 쓰고 해가 쨍쨍하면 선글라스."*
//       *"배경의 테두리를 없애고 그냥 구름이나 해 이런 것만 떠 있게 해줘."*
//
// 🪟 **면도 테두리도 없다.** 처음엔 둥근 상자에 하늘을 칠했는데, 그러면 화면에
//    **물건이 하나 더 생긴다** — 카드 안에 또 카드, 표지에 또 액자. 지금은 해·구름·비가
//    그냥 공중에 떠 있고 구르미가 그 사이에 선다. 상자가 없으니 **구르미가 주인공**이다.
//
// 쓰는 데가 둘이라 컴포넌트로 뺐다
//   · 편집기 카드(`Companion`) — **그날 날씨**
//   · 표지(`CoverGurumi`)       — **지금 시간**(해의 색·높이), 날씨를 알면 거기 더해진다
//   무엇을 띄울지는 둘 다 `modules/companion/stage.ts` 한 곳을 본다.
//
// 📐 상자는 눈에 안 보이지만 **자리는 차지한다**(`relative`). 비·구름은 그 안에 갇힌다 —
//    안 그러면 옆 글자 위로 비가 샌다. 그걸 걷어내려고 만든 것이라 되돌아가면 안 된다.
import { slimeSvgMarkup } from "@/modules/companion/slime";
import type { CompanionMood } from "@/modules/companion/mood";
import type {
  OrbTone,
  StageLayer,
  StageProp,
} from "@/modules/companion/stage";

export interface GurumiStageProps {
  /** 띄울 것 — 구름·내리는 것·해(달). */
  layer: StageLayer;
  mood: CompanionMood;
  prop: StageProp;
  /**
   * 해가 어떤 빛인가. 하늘 면이 없어진 뒤 **시간을 말하는 거의 유일한 수단**이다.
   * 편집기 카드는 시간을 모르므로 기본값(`sun`)을 쓴다.
   */
  orbTone?: OrbTone;
  /** 해가 떠 있는 높이(0 = 꼭대기, 1 = 바닥). `stage.ts` 의 `orbHeightFor`. */
  orbHeight?: number;
  /** 머리 위 별. 작은 무대에서는 꺼도 된다. */
  star?: boolean;
  /**
   * 지금 튀는 중인가 — 쓰다듬었거나 장소를 담았을 때.
   *
   * 왜 **무대가** 이걸 갖나: 부르는 쪽에서 `className` 으로 애니메이션 클래스를 넘기면
   *   **스타일이 안 먹는다.** styled-jsx 는 그 클래스를 정의한 컴포넌트의 JSX 에만
   *   표식을 붙이는데, 무대의 상자는 *이* 파일의 JSX 라 바깥에서 넘긴 클래스는
   *   표식을 못 받는다(2026-11-05 실제로 당했다).
   */
  hop?: boolean;
  /**
   * 간식을 먹는 중(2026-11-13, 오너: "실제로 먹는 모션도"). 🍙 이 위에서 떨어져 입으로 들어가고,
   *   구르미가 오물오물 씹으며 몸을 눌렀다 폈다 한다. 약 2.4초 — Companion 의 반응 시간과 같다.
   */
  eating?: boolean;
  /** 구르미 옆에 떠 있는 여행지 아이템(이모지 하나). 없으면 안 띄운다. (2026-11-13) */
  souvenir?: string | null;
  /** 크기는 **쓰는 쪽이 정한다**(카드와 표지가 다르다). */
  className?: string;
  /** 화면낭독기용 한 줄. 없으면 장식으로 둔다. */
  label?: string;
}

/**
 * 구름.
 *
 * 처음엔 둥근 사각형 하나였다. 하늘(면) 위에서는 그걸로도 구름으로 읽혔는데,
 *   면을 걷어내고 앱 배경 위에 바로 띄우니 **흰 알약**으로 보였다(2026-11-05).
 *   배경이 받쳐 주지 않으면 **모양 혼자서** 구름이라고 말해야 한다 — 그래서
 *   덩어리 셋을 겹친 실루엣으로 바꿨다.
 *
 * 흰색에 옅은 그림자를 두르는 것도 같은 이유다. 크림색 배경 위의 흰색은 그냥 사라진다.
 */
function Cloud({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 48 22"
      className={["absolute", className].join(" ")}
      style={{ filter: "drop-shadow(0 1px 3px rgba(74,60,99,0.22))" }}
    >
      <g fill="#FFFFFF">
        <circle cx="14" cy="12.5" r="8.5" />
        <circle cx="27" cy="9.5" r="10.5" />
        <circle cx="38" cy="14" r="7.5" />
        <rect x="5.5" y="13.5" width="37" height="8.5" rx="4.25" />
      </g>
    </svg>
  );
}

/** 밤에만 뜨는 별 몇 개. 달 하나로는 밤이라는 말이 약하다. */
function Stars() {
  return (
    <>
      <span
        aria-hidden
        className="absolute right-[18%] top-[8%] h-[5%] w-[5%] rounded-full bg-white/90"
      />
      <span
        aria-hidden
        className="absolute right-[34%] top-[22%] h-[3.5%] w-[3.5%] rounded-full bg-white/70"
      />
      <span
        aria-hidden
        className="absolute left-[10%] top-[30%] h-[3%] w-[3%] rounded-full bg-white/60"
      />
    </>
  );
}

const ORB_STYLE: Record<OrbTone, string> = {
  sun: "bg-[radial-gradient(circle,#FFFBE8_0%,#FFD978_55%,rgba(255,217,120,0)_100%)]",
  warm: "bg-[radial-gradient(circle,#FFF0D8_0%,#FF9F6B_55%,rgba(255,159,107,0)_100%)]",
  moon: "bg-[radial-gradient(circle,#FFFDF2_0%,#DCD6FF_60%,rgba(220,214,255,0)_100%)]",
};

const ORB_GLOW: Record<OrbTone, string> = {
  sun: "0 0 20px 6px rgba(255,214,110,0.55)",
  warm: "0 0 22px 7px rgba(255,150,100,0.5)",
  moon: "0 0 18px 6px rgba(214,208,255,0.6)",
};

export default function GurumiStage({
  layer,
  mood,
  prop,
  orbTone = "sun",
  orbHeight = 0.14,
  star = false,
  hop = false,
  eating = false,
  souvenir = null,
  className = "",
  label,
}: GurumiStageProps) {
  return (
    <div
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      // 면도 테두리도 그림자도 없다. `overflow-hidden` 만 남는다 — 비가 옆으로 새지 않게.
      className={[
        "relative overflow-hidden",
        hop && !eating ? "stage-hop" : "",
        className,
      ].join(" ")}
    >
      {/* 해 / 달 — 왼쪽 위. 색과 높이가 시간을 말한다. */}
      {layer.orb && (
        <span
          aria-hidden
          className={[
            "absolute left-[12%] h-[20%] w-[20%] rounded-full",
            ORB_STYLE[orbTone],
          ].join(" ")}
          style={{
            top: `${Math.round(orbHeight * 100)}%`,
            boxShadow: ORB_GLOW[orbTone],
          }}
        />
      )}

      {orbTone === "moon" && layer.orb && <Stars />}

      {/* 구름 — 많을수록 흐리다. 자리를 고정해 둔 이유: 무작위로 두면 다시 그릴 때마다
          구름이 순간이동한다(React 는 같은 날씨여도 리렌더가 잦다). */}
      {layer.clouds >= 1 && <Cloud className="right-[2%] top-[12%] w-[38%]" />}
      {layer.clouds >= 2 && (
        <Cloud className="left-[0%] top-[27%] w-[31%] opacity-95" />
      )}
      {layer.clouds >= 3 && (
        <Cloud className="right-[22%] top-[0%] w-[27%] opacity-85" />
      )}

      {/* 내리는 것 */}
      {layer.falling === "rain" && <span aria-hidden className="stage-rain" />}
      {layer.falling === "snow" && <span aria-hidden className="stage-snow" />}

      {/* 구르미 — 가운데 아래. 상자가 안 보이므로 바닥 그림자도 그리지 않는다
          (그림자만 남으면 허공에 그림자가 떠 있는 꼴이 된다). */}
      <span
        aria-hidden
        className={[
          "absolute inset-x-[16%] bottom-0 top-[24%] block [&>svg]:h-full [&>svg]:w-full",
          eating ? "stage-chomp" : "",
        ].join(" ")}
        dangerouslySetInnerHTML={{ __html: slimeSvgMarkup({ mood, prop, star, chewing: eating }) }}
      />

      {/* 여행지 아이템 — 오른쪽 위에 둥실. 구르미 얼굴을 가리지 않는 자리다. */}
      {souvenir && (
        <span aria-hidden className="stage-souvenir absolute right-[2%] top-[30%] text-[0.95rem] leading-none drop-shadow-sm">
          {souvenir}
        </span>
      )}

      {/* 간식 — 오른쪽 위에서 포물선으로 떨어져 입(무대 기준 가로 51%·세로 75%)으로 들어간다 */}
      {eating && (
        <span aria-hidden className="stage-snack absolute left-[51%] top-[75%] text-[1.1rem] leading-none">
          🍙
        </span>
      )}

      <style jsx>{`
        /* 젤리답게 눌렸다 퍼진다. 기준점이 **발밑**인 이유: 가운데를 기준으로 눌리면
           바닥에서 발이 뜬다. */
        .stage-hop {
          transform-origin: 50% 100%;
          animation: stage-hop 0.55s ease-out 2;
        }
        @keyframes stage-hop {
          0% {
            transform: translateY(0) scale(1, 1);
          }
          25% {
            transform: translateY(-8px) scale(0.92, 1.1);
          }
          55% {
            transform: translateY(0) scale(1.12, 0.88);
          }
          78% {
            transform: translateY(0) scale(0.97, 1.04);
          }
          100% {
            transform: translateY(0) scale(1, 1);
          }
        }

        .stage-rain,
        .stage-snow {
          position: absolute;
          inset: 0;
        }

        /* 빗방울 — 하늘 면이 사라져서 **밝은 앱 배경 위**에 바로 뜬다.
           전에는 먹구름 위라 흰 빗줄기였는데, 그 색이면 연보라 위에서 안 보인다.
           그래서 지도 위 비와 같은 **중간톤 파랑**을 쓴다(보이게 하는 건 대비다). */
        .stage-rain {
          background-image:
            radial-gradient(
              1px 6px at 50% 50%,
              rgba(78, 108, 160, 0.65) 0%,
              rgba(78, 108, 160, 0.5) 55%,
              rgba(78, 108, 160, 0) 100%
            ),
            radial-gradient(
              0.8px 5px at 50% 50%,
              rgba(108, 138, 188, 0.45) 0%,
              rgba(108, 138, 188, 0) 100%
            );
          background-size:
            22px 30px,
            31px 38px;
          background-position:
            3px 0,
            16px 12px;
          animation: stage-rain-fall 0.75s linear infinite;
        }

        @keyframes stage-rain-fall {
          from {
            background-position-y: 0, 0;
          }
          to {
            background-position-y: 30px, 38px;
          }
        }

        /* 눈 — 흰 점이라 밝은 배경에서 묻힌다. 그래서 가장자리에 옅은 파랑을 둘러
           형태를 남긴다(파비콘에서 쓴 것과 같은 수법). */
        .stage-snow {
          background-image:
            radial-gradient(
              1.7px at 50% 50%,
              rgba(255, 255, 255, 0.98) 0%,
              rgba(150, 180, 225, 0.55) 70%,
              rgba(150, 180, 225, 0) 100%
            ),
            radial-gradient(
              1.3px at 50% 50%,
              rgba(255, 255, 255, 0.9) 0%,
              rgba(150, 180, 225, 0.4) 70%,
              rgba(150, 180, 225, 0) 100%
            );
          background-size:
            26px 34px,
            35px 44px;
          background-position:
            0 0,
            18px 16px;
          animation: stage-snow-fall 4.5s linear infinite;
        }

        @keyframes stage-snow-fall {
          from {
            background-position-y: 0, 0;
          }
          to {
            background-position-y: 34px, 44px;
          }
        }

        /* 아이템은 구르미와 박자를 달리해 천천히 뜬다 — 같이 뜨면 붙어 있는 장식처럼 보인다 */
        .stage-souvenir {
          animation: stage-souvenir 2.6s ease-in-out infinite;
        }
        @keyframes stage-souvenir {
          0%,
          100% {
            transform: translateY(0) rotate(-6deg);
          }
          50% {
            transform: translateY(-4px) rotate(6deg);
          }
        }

        /* 🍙 이 날아와 입 속으로 사라진다. 기준점은 간식의 가운데. */
        .stage-snack {
          transform: translate(-50%, -50%);
          animation: stage-snack 0.7s cubic-bezier(0.3, 0, 0.6, 1) forwards;
        }
        @keyframes stage-snack {
          0% {
            transform: translate(150%, -260%) rotate(-30deg) scale(1);
            opacity: 0;
          }
          15% {
            opacity: 1;
          }
          70% {
            transform: translate(-50%, -60%) rotate(10deg) scale(0.9);
            opacity: 1;
          }
          100% {
            transform: translate(-50%, -50%) rotate(0deg) scale(0.15);
            opacity: 0;
          }
        }

        /* 삼킨 뒤 오물오물 — 몸은 발밑 기준으로 눌렸다 폈다, 입은 열렸다 닫혔다. */
        .stage-chomp {
          transform-origin: 50% 100%;
          animation: stage-chomp 0.32s ease-in-out 0.6s 5;
        }
        @keyframes stage-chomp {
          0%,
          100% {
            transform: scale(1, 1);
          }
          50% {
            transform: scale(1.06, 0.93);
          }
        }
        .stage-chomp :global(.slime-chew) {
          transform-box: fill-box;
          transform-origin: center;
          animation: slime-chew 0.32s ease-in-out 0.6s 5;
        }
        @keyframes slime-chew {
          0%,
          100% {
            transform: scaleY(1);
          }
          50% {
            transform: scaleY(0.25);
          }
        }

        /* 움직임에 민감한 사용자에게는 내리지 않는다 (앱 전체 규칙) */
        @media (prefers-reduced-motion: reduce) {
          .stage-rain,
          .stage-snow {
            animation: none;
            opacity: 0.45;
          }
          .stage-hop,
          .stage-souvenir,
          .stage-chomp,
          .stage-chomp :global(.slime-chew) {
            animation: none;
          }
          /* 날아오는 움직임 없이 입 앞에 잠깐 보였다 사라진다 */
          .stage-snack {
            animation: none;
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}
