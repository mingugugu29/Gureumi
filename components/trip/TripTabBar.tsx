"use client";

// [여행루트] 여행 화면 아래 탭바 — 일정 / 일행 / 커뮤니티 + 내 정보. (v3-G, 2026-11-16)
//
// 2026-11-18 오너: 기록을 일행 탭에 합치고, 오른쪽 위에 있던 "내 정보"를 탭바 맨 끝으로 내렸다.
//   내 정보는 여행 화면의 탭이 아니라 다른 화면(/me)으로 가는 **링크**다 — 그래서 aria-current 가 없고
//   주소의 ?tab= 에도 들어가지 않는다.
//
// 오너 요청: "한 스크롤에 다 모여 있는 걸 앱처럼 화면 단위로". 상태는 RouteEditor 가 들고 있고
//   여기는 그리기만 한다. position:fixed 라서 PageShell **밖**에 둬야 한다(화면 전환 transform 안이면
//   화면이 아니라 그 상자 기준으로 붙는다 — 시트들과 같은 이유).
//
// 모양(글래스 디자인 11-16): 화면 아래에 떠 있는 원형 유리 버튼, 선택된 탭은 더 크고 밝게.
//   재질은 styles/tabbar.css, 아이콘은 lucide 라인 아이콘.
import Link from "next/link";
import { CalendarDays, Globe, UserRound, Users, type LucideIcon } from "lucide-react";
import { TRIP_TABS, type TripTab } from "@/modules/trip/tripTab";
import { markDirection } from "@/modules/shell/navDirection";

const ICONS: Record<TripTab, LucideIcon> = {
  plan: CalendarDays,
  party: Users,
  community: Globe,
};

export interface TripTabBarProps {
  tab: TripTab;
  onChange: (tab: TripTab) => void;
  /** 탭 옆에 붙일 작은 숫자(예: 일행 수). 0·없음이면 안 붙인다. */
  badges?: Partial<Record<TripTab, number>>;
}

export default function TripTabBar({ tab, onChange, badges = {} }: TripTabBarProps) {
  return (
    <nav aria-label="여행 화면" className="glass-tabbar">
      <ul className="glass-tabbar__list">
        {TRIP_TABS.map((t) => {
          const active = t.id === tab;
          const badge = badges[t.id];
          const Icon = ICONS[t.id];
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onChange(t.id)}
                aria-current={active ? "page" : undefined}
                aria-label={badge ? `${t.label} ${badge}명` : t.label}
                className="glass-tab"
              >
                <Icon aria-hidden size={active ? 22 : 20} strokeWidth={active ? 1.75 : 1.5} />
                <span>
                  {t.label}
                  {badge ? <span className="glass-tab__badge">{badge}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
        <li>
          <Link href="/me" onClick={() => markDirection("forward")} className="glass-tab">
            <UserRound aria-hidden size={20} strokeWidth={1.5} />
            <span>내 정보</span>
          </Link>
        </li>
      </ul>
    </nav>
  );
}
