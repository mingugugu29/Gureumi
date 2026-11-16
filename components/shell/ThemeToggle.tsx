"use client";

// [셸] 테마 자동 갱신 — **보이는 버튼 없음**. (2026-11-16)
//
// 예전엔 오른쪽 위에 떠 있는 테마 버튼이었다. 오너: "거슬린다" → 설정은 내 정보 화면(/me)의 ThemePicker 로 옮기고,
//   여기에는 "자동이면 시간이 흐를 때 일출·낮·일몰·밤을 바꿔 주는 일"만 남겼다(1분마다).
// 파일 이름은 layout 이 이미 알고 있어 그대로 둔다.
import { useEffect, useState } from "react";
import type { ThemePref } from "@/modules/theme/phase";
import { applyTheme, readPref, THEME_EVENT } from "@/modules/theme/themeClient";

export default function ThemeToggle() {
  const [pref, setPrefState] = useState<ThemePref>("auto");

  useEffect(() => {
    const p = readPref();
    setPrefState(p);
    applyTheme(p);
    // 내 정보 화면에서 바꾸면 따라간다
    const onChange = (e: Event) => setPrefState((e as CustomEvent<ThemePref>).detail);
    window.addEventListener(THEME_EVENT, onChange);
    return () => window.removeEventListener(THEME_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (pref !== "auto") return;
    const id = window.setInterval(() => applyTheme("auto"), 60_000);
    return () => window.clearInterval(id);
  }, [pref]);

  return null;
}
