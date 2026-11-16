"use client";

// [내 정보] 화면 테마 고르기 — 자동(시간에 따라 일출·낮·일몰·밤) / 라이트 / 다크. 기본은 자동. (2026-11-16)
import { useEffect, useState } from "react";
import { Moon, Sun, Sunrise, Sunset, SunMoon, type LucideIcon } from "lucide-react";
import { PHASE_LABEL, type ThemePhase, type ThemePref } from "@/modules/theme/phase";
import { currentPhase, readPref, setPref } from "@/modules/theme/themeClient";

const OPTIONS: { pref: ThemePref; label: string; Icon: LucideIcon }[] = [
  { pref: "auto", label: "자동", Icon: SunMoon },
  { pref: "light", label: "라이트", Icon: Sun },
  { pref: "dark", label: "다크", Icon: Moon },
];

const PHASE_ICON: Record<ThemePhase, LucideIcon> = { sunrise: Sunrise, day: Sun, sunset: Sunset, night: Moon };

export default function ThemePicker() {
  const [pref, setPrefState] = useState<ThemePref>("auto");
  const [phase, setPhase] = useState<ThemePhase | null>(null);

  useEffect(() => {
    setPrefState(readPref());
    setPhase(currentPhase());
  }, []);

  const NowIcon = phase ? PHASE_ICON[phase] : SunMoon;

  return (
    <div>
      <div role="radiogroup" aria-label="화면 테마" className="grid grid-cols-3 gap-1 rounded-full border border-line bg-surface p-1">
        {OPTIONS.map(({ pref: p, label, Icon }) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={pref === p}
            onClick={() => {
              setPrefState(p);
              setPref(p);
            }}
            className={[
              "inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition",
              pref === p ? "bg-ink text-paper" : "text-muted hover:text-ink",
            ].join(" ")}
          >
            <Icon aria-hidden size={16} strokeWidth={1.75} /> {label}
          </button>
        ))}
      </div>
      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted">
        <NowIcon aria-hidden size={13} strokeWidth={1.75} />
        {pref === "auto"
          ? `지금은 ${phase ? PHASE_LABEL[phase] : "…"} — 일출·일몰 무렵엔 하늘 색이 바뀌어요`
          : pref === "light"
            ? "늘 밝은 화면"
            : "늘 어두운 화면"}
      </p>
    </div>
  );
}
