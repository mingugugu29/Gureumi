// [테마] 브라우저 쪽 테마 적용·저장 — ThemeController(자동 갱신)와 ThemePicker(내 정보 화면)가 같이 쓴다. (2026-11-16)
// 첫 그림 전 적용은 app/layout.tsx 의 인라인 스크립트가 따로 한다(같은 규칙: modules/theme/phase.ts).
import { parsePref, resolveTheme, THEME_PREF_KEY, themePhaseAt, type ThemePhase, type ThemePref } from "./phase";

/** 설정을 바꾸면 이 이벤트로 알린다 — 같은 화면의 다른 컴포넌트(컨트롤러)가 따라 바뀐다. */
export const THEME_EVENT = "gurumi:theme-change";

export function readPref(): ThemePref {
  try {
    return parsePref(localStorage.getItem(THEME_PREF_KEY));
  } catch {
    return "auto"; // 저장소가 막혀 있으면 자동
  }
}

export function currentPhase(): ThemePhase {
  return themePhaseAt(Date.now(), new Date().getTimezoneOffset());
}

/** <html> 에 dark 클래스·data-phase 를 맞추고, 지금 그린 시간대를 돌려준다. */
export function applyTheme(pref: ThemePref): ThemePhase {
  const { dark, phase } = resolveTheme(pref, currentPhase());
  const el = document.documentElement;
  el.classList.toggle("dark", dark);
  el.setAttribute("data-phase", phase);
  return phase;
}

/** 설정 저장 + 바로 적용 + 알림. 자동은 저장값을 지운다(기본값이 자동이라). */
export function setPref(pref: ThemePref): ThemePhase {
  try {
    if (pref === "auto") localStorage.removeItem(THEME_PREF_KEY);
    else localStorage.setItem(THEME_PREF_KEY, pref);
  } catch {
    /* 저장 실패해도 이번 방문에는 적용된다 */
  }
  const phase = applyTheme(pref);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: pref }));
  return phase;
}
