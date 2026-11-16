"use client";

// [셸] 폰 화면 상단 고정 헤더. (V5-모바일 흐름)
//
// 왜 필요한가: 표지·편집기·설정이 각자 자기 제목만 크게 띄우고 있었다. 폰에서는 그게
//   "서로 다른 웹페이지 세 개"로 읽힌다. 모든 화면 맨 위에 같은 줄(뒤로·제목·단계)이
//   있으면 한 앱 안에서 칸을 옮기는 것으로 읽힌다.
//
// 왜 `lg:hidden` 인가: 데스크톱은 화면이 넓어 제목이 본문 안에 있어도 길을 잃지 않는다.
//   폭이 좁을 때만 쓰는 장치다 — 데스크톱 레이아웃은 손대지 않는다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { markDirection } from "@/modules/shell/navDirection";
import ProfileButton from "./ProfileButton";

export interface BackTarget {
  /**
   * 돌아갈 주소. **비우면 브라우저 이력으로** 한 칸 돌아간다.
   * 흐름상 돌아갈 곳이 정해져 있으면 주소를 주는 쪽이 낫다 —
   * 주소를 직접 치고 들어온 사람에게도 동작하기 때문이다.
   */
  href?: string;
  /** 어디로 돌아가는지. 화면에는 안 보이고 스크린리더만 읽는다. */
  label?: string;
  /**
   * 떠나기 직전에 할 일(쿠키 기록 등). 전환 방향은 셸이 알아서 남기므로
   * 여기서 할 일은 **그 화면만의 뒷정리**다.
   */
  onLeave?: () => void;
}

export interface AppHeaderProps {
  title: string;
  /** 제목 아래 작은 줄(날짜·기간 등). 없으면 한 줄 헤더가 된다. */
  subtitle?: string;
  /** 없으면 뒤로가기를 그리지 않는다 — 흐름의 첫 화면이 그렇다. */
  back?: BackTarget;
  /** "1/2" 같은 단계 표시. 흐름 밖의 화면(설정 등)에서는 생략한다. */
  step?: { current: number; total: number };
  /** 오른쪽에 둘 버튼 하나 정도. */
  action?: ReactNode;
  /** 내 정보 버튼을 숨긴다 — 내 정보 화면 자신에서. */
  hideProfile?: boolean;
}

/** 터치로 누를 수 있는 최소 크기(44px)를 지키는 원형 버튼. */
const TAP = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-soft transition active:bg-paper-soft";

function ChevronLeft() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

export default function AppHeader({
  title,
  subtitle,
  back,
  step,
  action,
  hideProfile = false,
}: AppHeaderProps) {
  const router = useRouter();

  return (
    <header className="glass-bar sticky top-0 z-40 lg:hidden">
      {/* 노치 높이만큼 먼저 밀어낸다 — 제목이 상태바에 가리지 않게 */}
      <div className="pt-safe" />
      <div className="mx-auto flex w-full max-w-6xl items-center gap-1 px-2">
        {back ? (
          back.href ? (
            <Link
              href={back.href}
              // 떠나기 직전에 방향을 남긴다 — 도착한 화면이 왼쪽에서 들어온다.
              onClick={() => {
                back.onLeave?.();
                markDirection("back");
              }}
              aria-label={back.label ?? "뒤로"}
              className={TAP}
            >
              <ChevronLeft />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                back.onLeave?.();
                markDirection("back");
                router.back();
              }}
              aria-label={back.label ?? "뒤로"}
              className={TAP}
            >
              <ChevronLeft />
            </button>
          )
        ) : (
          // 뒤로가기가 없어도 제목 위치는 그대로여야 한다 — 화면마다 제목이 들썩이면
          // 같은 헤더로 안 보인다.
          <span aria-hidden className="h-11 w-11 shrink-0" />
        )}

        <div className="min-w-0 flex-1 py-2">
          <p className="truncate text-[15px] font-semibold leading-tight text-ink">
            {title}
          </p>
          {subtitle && (
            <p className="truncate text-[11px] leading-tight text-muted">
              {subtitle}
            </p>
          )}
        </div>

        {/* 오른쪽: 단계 · 화면별 버튼 · 내 정보. (예전엔 떠 있는 테마 버튼 자리를 비워 뒀다 — 그 버튼은 내 정보로 갔다) */}
        <div className="flex shrink-0 items-center gap-1.5 pr-2">
          {step && (
            <span className="rounded-full bg-paper-soft px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted">
              {step.current}/{step.total}
            </span>
          )}
          {action}
          {!hideProfile && <ProfileButton />}
        </div>
      </div>
    </header>
  );
}
