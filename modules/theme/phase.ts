// [테마] 시간에 따라 바뀌는 화면 — 일출 · 낮(라이트) · 일몰 · 밤(다크). (2026-11-16 오너 요청)
//
// 기본은 "자동". 설정(오른쪽 위 테마 버튼)에서 자동 / 라이트 / 다크를 고를 수 있다.
// 일출·일몰 시각은 날짜로 계산한다(NOAA 근사식, 오차 수 분). 위치 권한은 묻지 않는다 — 한국 시간대면 서울,
//   아니면 시간대에서 어림한 위치. 한국 안에서는 일출이 많아야 30분 남짓 차이라 화면 분위기에는 충분하다.
//
// ⚠️ themePhaseAt 은 **바깥 변수를 하나도 쓰지 않는다** — app/layout.tsx 가 이 함수의 소스를 그대로
//    <head> 인라인 스크립트에 넣어 첫 그림 전에 테마를 정한다(깜빡임 방지). import·상수를 쓰면 거기서 깨진다.

export type ThemePref = "auto" | "light" | "dark";
export type ThemePhase = "sunrise" | "day" | "sunset" | "night";

export const THEME_PREF_KEY = "gurumi:theme";

/**
 * 일출 40분 전 ~ 1시간 뒤 = 일출 모드, 일몰 1시간 전 ~ 40분 뒤 = 일몰 모드.
 * 위치: 한국 시간대(−540)면 서울. 다른 시간대면 그 시간대의 중심 경도(15°/시간)·위도 37.5 로 어림한다 —
 *   서울 좌표에 해외 기기 시각을 섞으면 낮밤이 통째로 틀린다(Codex 검증).
 */
export function themePhaseAt(nowMs: number, tzOffsetMin: number): ThemePhase {
  const lat = tzOffsetMin === -540 ? 37.5665 : 37.5;
  const lng = tzOffsetMin === -540 ? 126.978 : -tzOffsetMin / 4;
  const rad = Math.PI / 180;
  const d = new Date(nowMs);
  const doy = Math.floor((nowMs - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);
  const g = ((2 * Math.PI) / 365) * (doy - 1);
  const eqt =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const cosHa = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  const ha = Math.acos(Math.max(-1, Math.min(1, cosHa))) / rad;
  const wrap = (m: number) => ((m % 1440) + 1440) % 1440;
  // getTimezoneOffset 은 UTC−현지(분) — 한국은 −540. 현지 = UTC − offset.
  const rise = wrap(720 - 4 * (lng + ha) - eqt - tzOffsetMin);
  const set = wrap(720 - 4 * (lng - ha) - eqt - tzOffsetMin);
  const now = wrap(d.getUTCHours() * 60 + d.getUTCMinutes() - tzOffsetMin);
  if (now >= rise - 40 && now < rise + 60) return "sunrise";
  if (now >= set - 60 && now < set + 40) return "sunset";
  if (now >= rise + 60 && now < set - 60) return "day";
  return "night";
}

/** 고른 설정 + 지금 시간대 → 실제로 그릴 모양. 라이트·다크를 고르면 일출·일몰 없이 그 하나로. */
export function resolveTheme(pref: ThemePref, phase: ThemePhase): { dark: boolean; phase: ThemePhase } {
  if (pref === "light") return { dark: false, phase: "day" };
  if (pref === "dark") return { dark: true, phase: "night" };
  return { dark: phase === "night" || phase === "sunset", phase };
}

export function parsePref(v: unknown): ThemePref {
  return v === "light" || v === "dark" ? v : "auto";
}

export const PHASE_LABEL: Record<ThemePhase, string> = {
  sunrise: "일출",
  day: "낮",
  sunset: "일몰",
  night: "밤",
};
