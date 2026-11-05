"use client";

// [셸] 라이트/다크 전환 버튼 — 오른쪽 위에 고정. 라이트 = 해(☀), 다크 = 초승달(☾).
//
// 아이콘은 "지금 상태"를 보여준다(라이트일 때 해, 다크일 때 달). 누르면 반대로 바뀐다.
// 선택은 localStorage("theme")에 저장하고, 첫 그림 전 적용은 layout.tsx 의 인라인 스크립트가 맡는다.
// 저장소가 막힌 환경(시크릿 창 등)에서도 전환 자체는 동작해야 해서 모두 try/catch 로 감싼다.
import { useEffect, useState } from "react";

export default function ThemeToggle() {
  // 서버는 선택을 모른다 — 처음엔 null 로 두고, 붙은 뒤에 <html> 의 class 를 읽는다.
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    setDark(next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      /* 저장 실패해도 이번 방문에는 적용된다 */
    }
  }

  const isDark = dark === true;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "라이트 모드로 전환" : "다크 모드로 전환"}
      aria-pressed={isDark}
      className="fixed right-3 top-3 z-50 grid h-11 w-11 place-items-center rounded-full border border-line bg-surface/80 text-ink-soft shadow-soft backdrop-blur transition hover:text-ink active:scale-95"
      style={{ top: "max(0.75rem, env(safe-area-inset-top))" }}
    >
      {isDark ? (
        <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      ) : (
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="h-5 w-5"
        >
          <circle cx="12" cy="12" r="4" fill="currentColor" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      )}
    </button>
  );
}
