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
import { useLayoutEffect, useState } from "react";

/** 이 너비보다 넓으면 폰 틀로 감싼다. */
const FRAME_FROM_PX = 640;
const PHONE_W = 390;
const PHONE_H = 844;

export default function PhoneFrame({ children }: { children: React.ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);

  useLayoutEffect(() => {
    let inFrame = false;
    try {
      inFrame = window.self !== window.top;
    } catch {
      inFrame = true; // 다른 사이트 틀 안 — 건드리지 않는다
    }
    const url = new URL(window.location.href);
    if (inFrame || url.searchParams.get("frame") === "0" || window.innerWidth < FRAME_FROM_PX) return;
    setSrc(url.pathname + url.search);
  }, []);

  if (!src) return <>{children}</>;

  const wide = new URL(src, "http://x");
  wide.searchParams.set("frame", "0");

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 overflow-auto bg-paper-soft px-4 py-6">
      <div
        className="relative shrink-0 overflow-hidden rounded-[48px] border-[10px] border-ink bg-paper shadow-2xl"
        style={{ width: PHONE_W + 20, height: `min(${PHONE_H + 20}px, calc(100svh - 96px))` }}
      >
        {/* 위 카메라 자리 — 화면을 가리지 않게 테두리 위에 얹는다 */}
        <span aria-hidden className="absolute left-1/2 top-1.5 z-10 h-6 w-28 -translate-x-1/2 rounded-full bg-ink" />
        <iframe
          src={src}
          title="구르미 앱 화면"
          className="h-full w-full border-0"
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
