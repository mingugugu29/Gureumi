"use client";

// [데모] PC 에서도 폰 화면처럼 보이게. (2026-11-17 오너: "데모는 앱 버전으로 — PC에서도 폰 화면처럼")
//
// 왜 iframe 인가
//   화면 배치(Tailwind sm:/lg:)는 **창 너비**를 보고 정해진다. 바깥 상자만 390px 로 줄이면
//   창은 여전히 넓어서 넓은 화면 배치(지도·목록 나란히)가 그대로 나온다.
//   iframe 안은 그 자체가 390px 창이라 폰과 **똑같은** 배치·시트·탭바가 나온다.
//
// 동작
//   · 폰(좁은 창)·iframe 안·`?frame=0` → 아무것도 안 하고 그대로 그린다.
//   · 넓은 창 → 처음 그린 화면을 걷어내고 가운데 폰 모양 틀에 같은 주소를 띄운다.
//     (useLayoutEffect 라 화면에 칠해지기 전에 바뀐다 — 넓은 화면이 번쩍 보이지 않는다.)
//   · 걷어낼 화면 안의 편집기는 `usePhoneFrameHost()` 로 "곧 틀 안으로 옮겨진다"를 알 수 있다 —
//     한 번만 해야 하는 일(초안을 폰 여행으로 저장 등)은 틀 안 화면에 맡긴다(modules/shell/phoneFrame.ts).
import { createContext, useContext, useLayoutEffect, useState } from "react";
import { framesThisWindow, PHONE_FRAME_ATTR } from "@/modules/shell/phoneFrame";

/** PhoneFrame 이 감싼 화면이면 true. 틀로 옮겨질지는 `framesThisWindow()` 로 본다. */
const PhoneFrameHost = createContext(false);

/** 이 화면이 PhoneFrame 안에 그려졌나. 틀 밖이면 false 라 기존 동작 그대로. */
export function usePhoneFrameHost(): boolean {
  return useContext(PhoneFrameHost);
}

const PHONE_W = 390;
const PHONE_H = 844;

export default function PhoneFrame({ children }: { children: React.ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!framesThisWindow()) return;
    setSrc(window.location.pathname + window.location.search);
  }, []);

  if (!src) return <PhoneFrameHost.Provider value>{children}</PhoneFrameHost.Provider>;

  const wide = new URL(src, "http://x");
  wide.searchParams.set("frame", "0");

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 overflow-auto bg-paper-soft px-4 py-6">
      {/* 폰 몸체 색은 테마와 상관없이 짙게 고정 — 다크 테마에서 ink 는 밝은 색이라 흰 테두리가 된다 */}
      <div
        className="flex shrink-0 flex-col overflow-hidden rounded-[48px] border-[10px] border-[#17141f] bg-[#17141f] shadow-2xl"
        style={{ width: PHONE_W + 20, height: `min(${PHONE_H + 20}px, calc(100svh - 96px))` }}
      >
        {/* 상태바 줄 + 카메라 자리 — 앱 화면(헤더)을 가리지 않게 화면 위에 따로 둔다 */}
        <div aria-hidden className="relative h-7 shrink-0">
          <span className="absolute left-1/2 top-1 h-5 w-24 -translate-x-1/2 rounded-full bg-black" />
        </div>
        <iframe
          src={src}
          {...{ [PHONE_FRAME_ATTR]: "" }}
          title="구르미 앱 화면"
          className="w-full flex-1 rounded-b-[38px] border-0 bg-paper"
          // 같은 사이트라 쿠키·저장소가 그대로 이어진다. 위치·클립보드는 앱 기능(내 위치·초대 링크 복사)에 쓴다.
          allow="geolocation; clipboard-write"
        />
      </div>
      <p className="text-center text-xs text-muted">
        폰 화면으로 보는 중이에요 ·{" "}
        <a href={wide.pathname + wide.search} className="font-medium text-ink underline">
          넓은 화면으로 보기
        </a>
      </p>
    </div>
  );
}
