"use client";

// [여행루트] 여행 화면 아래 탭바 — 📋 일정 / 🗺️ 지도 / 📖 기록 / 👥 일행. (v3-G, 2026-11-16)
//
// 오너 요청: "한 스크롤에 다 모여 있는 걸 앱처럼 화면 단위로". 상태는 RouteEditor 가 들고 있고
//   여기는 그리기만 한다. position:fixed 라서 PageShell **밖**에 둬야 한다(화면 전환 transform 안이면
//   화면이 아니라 그 상자 기준으로 붙는다 — 시트들과 같은 이유).
import { TRIP_TABS, type TripTab } from "@/modules/trip/tripTab";

export interface TripTabBarProps {
  tab: TripTab;
  onChange: (tab: TripTab) => void;
  /** 탭 옆에 붙일 작은 숫자(예: 일행 수). 0·없음이면 안 붙인다. */
  badges?: Partial<Record<TripTab, number>>;
}

export default function TripTabBar({ tab, onChange, badges = {} }: TripTabBarProps) {
  return (
    <nav
      aria-label="여행 화면"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur pb-safe"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {TRIP_TABS.map((t) => {
          const active = t.id === tab;
          const badge = badges[t.id];
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onChange(t.id)}
                aria-current={active ? "page" : undefined}
                className={[
                  "flex w-full flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition",
                  active ? "text-brand-700" : "text-muted hover:text-ink",
                ].join(" ")}
              >
                <span
                  aria-hidden
                  className={[
                    "text-xl leading-none transition",
                    active ? "scale-110" : "opacity-70 grayscale",
                  ].join(" ")}
                >
                  {t.icon}
                </span>
                <span>
                  {t.label}
                  {badge ? <span className="ml-0.5 text-muted-soft">{badge}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
