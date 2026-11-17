"use client";

// [동행] 여행에 따라다니는 캐릭터. (G1 — 게임화 1차 시험, 2026-11-03)
//
// 🧪 이건 **판단용 시제품이다.** 마음에 안 들면 이 파일과 `modules/companion/` 을
//    지우고 `RouteEditor` 에서 한 줄 빼면 흔적이 남지 않는다.
//
// 그림을 왜 SVG로 그렸나
//   이 앱에는 이미지가 **한 장도 없다**(이모지와 CSS 뿐). 캐릭터는 첫 아트 자산인데,
//   PNG로 시작하면 표정 하나 늘릴 때마다 그림 파일이 늘어난다. 먼저 코드로 그려 두면
//   표정·소품을 공짜로 늘렸다 줄였다 하며 **개념이 맞는지부터** 볼 수 있다.
//   (개념이 통과하면 그때 제대로 된 그림으로 갈아 끼우면 된다.)
//
// 🟣 2026-11-04 — 구름에서 **슬라임**으로 바뀌었다 (오너 지시).
//   그리고 그림이 이 파일을 떠나 `modules/companion/slime.ts` 로 갔다. 같은 캐릭터가
//   지도의 "내 위치" 마커로도 서기 때문이다 — 거기는 React 밖이라 JSX 를 못 쓴다.
//   여기는 이제 **말풍선·쓰다듬기·흔들림**만 맡는다. 몸은 slime.ts 가 그린다.
//
// 🌦️ 2026-11-05 — 구르미 뒤에 **그날 날씨 무대**가 생겼다 (오너 지시).
//   그전까지 날씨는 화면 전체(글자 뒤)에 내렸는데, 글자를 방해하지 않으려고 자꾸
//   옅게 누르다 보니 "있으나 마나"가 됐다. 작은 상자 안으로 옮기니 진해도 되고
//   방해하지도 않는다 — 그래서 화면 배경 연출(`WeatherScene`)은 **없앴다**.
//   무대 자체는 `components/companion/GurumiStage.tsx` 가 그린다.
//   🪟 2026-11-05 — 그 무대의 **하늘 면과 테두리는 걷어냈다**(오너 지시).
//      해·구름·비만 공중에 떠 있고, 카드 안에 또 다른 상자가 생기지 않는다.
import { Check, Cookie } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { WeatherCondition } from "@/types";
import { POKE_LINES, pickLine, type CompanionMood, type CompanionView } from "@/modules/companion/mood";
import { WEATHER_LABEL, weatherLayer } from "@/modules/companion/stage";
import GurumiStage from "../companion/GurumiStage";
import GurumiBagSheet from "../companion/GurumiBagSheet";
import type { Souvenir } from "@/modules/companion/souvenir";
import type { GurumiStyle } from "@/modules/companion/gurumiStyle";
import { useGurumiBag } from "@/modules/companion/useGurumiBag";

export interface CompanionProps {
  view: CompanionView;
  /** 이름. 아직 정하지 않았으면 비워 둔다 — 이름 없이도 말은 한다. */
  name?: string;
  /**
   * 지금 보고 있는 날의 날씨 — 구르미 둘레에 뜬다. 모르면 null.
   *
   * 모르면 **아무것도 안 뜬다**(구르미만 있다). 맑은 해를 띄우면 그건
   *   "예보가 없다"가 아니라 "맑다"는 말이 된다 — 지어내지 않는다.
   */
  condition?: WeatherCondition | null;
  clearLabel?: string;
  onClear?: () => void;
  foodAvailable?: boolean;
  fed?: boolean;
  onFeed?: () => void;
  /**
   * 이 여행의 지역 아이템(2026-11-13). 첫날부터(unlocked) 가방에 들어가고, 여행 중(travelling)엔 옆에 뜬다.
   * tripKey 로 같은 여행을 두 번 세지 않는다.
   */
  souvenir?: { current: Souvenir; unlocked: boolean; travelling: boolean; tripKey: string };
  /** 내 구르미 모양·색(일행마다 다르다). 없으면 원래 구르미. */
  gurumi?: GurumiStyle;
}

export default function Companion({
  view,
  name,
  condition = null,
  clearLabel,
  onClear,
  foodAvailable = false,
  fed = false,
  onFeed,
  souvenir,
  gurumi,
}: CompanionProps) {
  const { bag, ready, collect } = useGurumiBag();
  const [bagOpen, setBagOpen] = useState(false);
  /** 방금 받은 아이템 — 말풍선으로 한 번 알려 준다. */
  const [gotItem, setGotItem] = useState<Souvenir | null>(null);
  const souvenirId = souvenir?.current.id;
  const souvenirUnlocked = souvenir?.unlocked ?? false;
  const souvenirTrip = souvenir?.tripKey;
  useEffect(() => {
    if (!ready || !souvenirUnlocked || !souvenirId || !souvenirTrip || !souvenir) return;
    if (collect(souvenirId, souvenirTrip)) {
      setGotItem(souvenir.current);
      const t = setTimeout(() => setGotItem(null), 3200);
      return () => clearTimeout(t);
    }
    // souvenir 객체는 매번 새로 만들어지므로 id·여행 키로만 다시 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, souvenirUnlocked, souvenirId, souvenirTrip, collect]);
  /** 간식 = 이 여행지 특산품(souvenir.ts 머리말). 지역을 모르면 주먹밥. */
  const snack = souvenir?.current ?? null;
  const snackEmoji = snack?.emoji ?? "🍙";
  const snackName = snack && snack.id !== "stamp" ? `${snack.region} ${snack.name}` : "주먹밥";
  const [reaction, setReaction] = useState<"poke" | "clear" | "feed" | "fed" | null>(null);
  /**
   * 몇 번째 말을 보여줄지. 쓰다듬을 때마다 하나씩 넘어간다.
   * 처음 값은 **마운트 뒤에** 무작위로 정한다 — 서버 렌더와 첫 화면이 같은 말이어야
   * 하이드레이션이 어긋나지 않는다(서버는 늘 0번째를 그린다).
   */
  const [talk, setTalk] = useState(0);
  useEffect(() => {
    setTalk(Math.floor(Math.random() * 12));
  }, []);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gurumiButton = useRef<HTMLButtonElement>(null);
  const feedButton = useRef<HTMLButtonElement>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (reaction === "clear" && foodAvailable) feedButton.current?.focus();
  }, [reaction, foodAvailable]);

  function poke() {
    setTalk((n) => n + 1);
    setReaction("poke");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setReaction(null), 1600);
  }

  /**
   * 간식 주기 — 두 박자다(2026-11-13): ① 받아먹고 오물오물(2.2초) ② "맛있다!" 하며 폴짝(1.6초).
   *   씹는 동안 말풍선도 "냠냠" 으로 맞춘다. 그림과 말이 따로 놀면 먹는 것처럼 안 보인다.
   */
  function feed() {
    onFeed?.();
    gurumiButton.current?.focus();
    setReaction("feed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setReaction("fed");
      timer.current = setTimeout(() => setReaction(null), 1600);
    }, 2200);
  }

  function clear() {
    onClear?.();
    setReaction("clear");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setReaction(null), 2400);
  }

  const mood: CompanionMood = reaction ? "delighted" : view.mood;
  const line = reaction === "feed" ? `${snackName} 냠냠냠…` : reaction === "fed" ? `맛있다! 고마워 ${snackEmoji}` : reaction === "clear" ? `루트 클리어! ${snackName} 주세요 ${snackEmoji}` : reaction === "poke" ? pickLine(POKE_LINES, talk) : gotItem ? `${gotItem.region} ${gotItem.name} 받았다! ${gotItem.emoji}` : pickLine(view.lines, talk);

  return (
    // 2026-11-17 오너: 바깥 카드 테두리·배경을 없애고, 구르미 말만 말풍선 모양으로. 과자(간식창고)는 말풍선 바로 옆.
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        ref={gurumiButton}
        type="button"
        onClick={poke}
        aria-label={`${name || "동행"} 쓰다듬기${
          condition ? ` — 그날 ${WEATHER_LABEL[condition]}` : ""
        }`}
        className="companion-bob shrink-0 rounded-2xl transition active:scale-95"
      >
        <GurumiStage
          layer={weatherLayer(condition)}
          mood={mood}
          prop={view.prop}
          star
          hop={mood === "delighted" && reaction !== "feed"}
          eating={reaction === "feed"}
          snack={snackEmoji}
          gurumi={gurumi}
          className="h-[4.5rem] w-[4.5rem]"
        />
      </button>

      <div className="min-w-0 flex-1">
        {name && <p className="mb-1 pl-2 text-xs font-medium text-brand-700">{name}</p>}
        <div className="flex items-center gap-2">
          {/* 말풍선 — 꼬리는 왼쪽(구르미 쪽). 꼬리는 같은 색 네모를 45° 돌려 몸통 뒤에 반쯤 숨긴다 */}
          <p
            aria-live="polite"
            className="relative min-w-0 rounded-2xl border border-line/70 bg-surface px-3.5 py-2 text-sm leading-snug text-ink shadow-soft"
          >
            <span
              aria-hidden
              className="absolute -left-[5px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b border-l border-line/70 bg-surface"
            />
            <span className="relative">{line}</span>
          </p>
          {/* 간식창고 — 아이콘만(2026-11-17 오너: "과자 아이콘으로", "텍스트 옆으로") */}
          <button
            type="button"
            onClick={() => setBagOpen(true)}
            aria-label="간식창고"
            title="간식창고"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-soft transition hover:bg-paper-soft hover:text-brand-700"
          >
            <Cookie aria-hidden size={20} strokeWidth={1.75} />
          </button>
        </div>
      </div>
      {clearLabel && (
        <button type="button" onClick={clear} className="w-full rounded-full bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 sm:w-auto">
          <Check aria-hidden size={13} strokeWidth={2} className="mr-1 inline align-[-2px]" />{clearLabel}
        </button>
      )}
      {foodAvailable && (
        <button ref={feedButton} type="button" onClick={feed} className="w-full rounded-full bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 sm:w-auto">
          {snackEmoji} 간식 주기
        </button>
      )}
      {bagOpen && <GurumiBagSheet bag={bag} onClose={() => setBagOpen(false)} />}
      {fed && <span className="shrink-0 text-xs font-semibold text-brand-700">{snackEmoji} 구르미 배부름</span>}

      <style>{`
        /* 가만히 있어도 조금씩 뜬다 — 살아 있다는 신호는 이 정도면 충분하다 */
        .companion-bob { animation: companion-bob 3.2s ease-in-out infinite; }
        @keyframes companion-bob {
          0%, 100% { transform: translateY(0); }
          50%      { transform: translateY(-3px); }
        }
        /* 움직임에 민감한 사용자에게는 흔들지 않는다 (WeatherScene 과 같은 규칙) */
        @media (prefers-reduced-motion: reduce) {
          .companion-bob { animation: none; }
        }
      `}</style>
    </div>
  );
}
