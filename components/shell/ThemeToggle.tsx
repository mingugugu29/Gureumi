"use client";

// [셸] 화면 테마 설정 — 오른쪽 위 버튼 → 자동(시간에 따라) / 라이트 / 다크. (2026-11-16 오너 요청, 기본 자동)
//
// 자동이면 시간에 따라 일출 · 낮(라이트) · 일몰 · 밤(다크)이 바뀐다(modules/theme/phase.ts).
//   첫 그림 전 적용은 app/layout.tsx 인라인 스크립트, 그 뒤 시간 흐름은 여기서 1분마다 다시 본다.
// 버튼 아이콘은 지금 모양(일출·해·일몰·달). 저장은 localStorage(THEME_PREF_KEY), 막힌 환경에서도 이번 방문엔 적용.
import { useEffect, useRef, useState } from "react";
import { Check, Moon, Sun, Sunrise, Sunset, SunMoon, type LucideIcon } from "lucide-react";
import {
  parsePref,
  PHASE_LABEL,
  resolveTheme,
  SEOUL,
  THEME_PREF_KEY,
  themePhaseAt,
  type ThemePhase,
  type ThemePref,
} from "@/modules/theme/phase";

const PHASE_ICON: Record<ThemePhase, LucideIcon> = { sunrise: Sunrise, day: Sun, sunset: Sunset, night: Moon };

const OPTIONS: { pref: ThemePref; label: string; hint: string; Icon: LucideIcon }[] = [
  { pref: "auto", label: "자동", hint: "시간에 따라 일출·낮·일몰·밤", Icon: SunMoon },
  { pref: "light", label: "라이트", hint: "늘 밝게", Icon: Sun },
  { pref: "dark", label: "다크", hint: "늘 어둡게", Icon: Moon },
];

function currentPhase(): ThemePhase {
  return themePhaseAt(Date.now(), SEOUL.lat, SEOUL.lng, new Date().getTimezoneOffset());
}

function apply(pref: ThemePref): ThemePhase {
  const { dark, phase } = resolveTheme(pref, currentPhase());
  const el = document.documentElement;
  el.classList.toggle("dark", dark);
  el.setAttribute("data-phase", phase);
  return phase;
}

export default function ThemeToggle() {
  // 서버는 설정을 모른다 — 붙은 뒤에 읽는다(첫 그림은 인라인 스크립트가 이미 맞춰 놨다).
  const [pref, setPref] = useState<ThemePref>("auto");
  const [phase, setPhase] = useState<ThemePhase | null>(null);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let p: ThemePref = "auto";
    try {
      p = parsePref(localStorage.getItem(THEME_PREF_KEY));
    } catch {
      /* 저장소가 막혀 있으면 자동 */
    }
    setPref(p);
    setPhase(apply(p));
  }, []);

  // 자동일 때 시간이 흐르면 모양을 바꾼다(1분마다 — 일출·일몰 경계는 분 단위라 충분하다)
  useEffect(() => {
    if (pref !== "auto") return;
    const id = window.setInterval(() => setPhase(apply("auto")), 60_000);
    return () => window.clearInterval(id);
  }, [pref]);

  // 바깥을 누르거나 Esc 면 닫는다
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(next: ThemePref) {
    setPref(next);
    setPhase(apply(next));
    setOpen(false);
    try {
      if (next === "auto") localStorage.removeItem(THEME_PREF_KEY);
      else localStorage.setItem(THEME_PREF_KEY, next);
    } catch {
      /* 저장 실패해도 이번 방문에는 적용된다 */
    }
  }

  const Icon = phase ? PHASE_ICON[phase] : SunMoon;

  return (
    <div
      ref={wrapRef}
      className="fixed right-3 z-50"
      style={{ top: "max(0.75rem, env(safe-area-inset-top))" }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`화면 테마 설정 — 지금 ${pref === "auto" ? `자동(${phase ? PHASE_LABEL[phase] : ""})` : pref === "light" ? "라이트" : "다크"}`}
        className="btn-glass h-11 w-11 text-ink-soft"
      >
        <Icon aria-hidden size={20} strokeWidth={1.75} />
      </button>

      {open && (
        <div role="menu" aria-label="화면 테마" className="glass-sheet absolute right-0 mt-2 w-60 rounded-2xl p-1.5">
          {OPTIONS.map(({ pref: p, label, hint, Icon: OptIcon }) => (
            <button
              key={p}
              type="button"
              role="menuitemradio"
              aria-checked={pref === p}
              onClick={() => choose(p)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-paper-soft"
            >
              <OptIcon aria-hidden size={18} strokeWidth={1.5} className="shrink-0 text-ink-soft" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{label}</span>
                <span className="block text-xs text-muted">
                  {p === "auto" && phase && pref === "auto" ? `지금은 ${PHASE_LABEL[phase]} · ` : ""}
                  {hint}
                </span>
              </span>
              {pref === p && <Check aria-hidden size={16} strokeWidth={2} className="shrink-0 text-brand-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
