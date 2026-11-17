"use client";

// [동행] 작은 구르미 얼굴 — 일행 목록·코멘트에서 "누구의 구르미인지" 보여 준다. (2026-11-13)
// 그림은 slime.ts 하나에서만 만든다(지도 마커·편집기 카드와 같은 그림).
import { useId } from "react";
import { slimeSvgMarkup } from "@/modules/companion/slime";
import type { GurumiStyle } from "@/modules/companion/gurumiStyle";

export default function GurumiAvatar({ style, className = "h-9 w-9" }: { style: GurumiStyle; className?: string }) {
  // 그림마다 다른 그라데이션 id — 숨긴 탭의 같은 id 때문에 하얗게 보이던 문제(slime.ts uid 주석)
  const uid = useId();
  return (
    <span
      aria-hidden
      className={`block shrink-0 [&>svg]:h-full [&>svg]:w-full ${className}`}
      // 상수 표에서만 조립된 신뢰된 문자열이다(slime.ts 의 ⚠️ 주석)
      dangerouslySetInnerHTML={{ __html: slimeSvgMarkup({ style, star: false, mood: "curious", uid }) }}
    />
  );
}
