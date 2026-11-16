"use client";

// [설정] 어느 화면에서든 API 키 설정으로 갈 수 있는 떠 있는 버튼. (S4)
//
// 왜 필요한가: 주소를 외워서 치게 하면 안 된다. 눈에 보이는 입구가 있어야 한다.
//
// 위치는 **오른쪽 아래**다 — 왼쪽 아래는 Next.js 개발 표시기가 쓰고 있어 겹친다.
import { KeyRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface SettingsLauncherProps {
  /** 비어 있는 키가 있으면 빨간 점으로 알린다. */
  incomplete?: boolean;
}

export default function SettingsLauncher({
  incomplete = false,
}: SettingsLauncherProps) {
  const pathname = usePathname();

  // 설정 화면에서는 자기 자신으로 가는 버튼을 띄우지 않는다.
  if (pathname?.startsWith("/settings")) return null;

  // 여행 편집 화면에는 아래에 떠 있는 탭바(TripTabBar)가 있다 — 그 위로 올려 겹치지 않게.
  //   z 도 시트(z-50)·탭바(z-40) 아래(z-30)로 내려, 시트를 열면 시트가 덮는다. (Codex 디자인 검증 11-16)
  const aboveTabBar = Boolean(pathname?.startsWith("/trip/") && !pathname.startsWith("/trip/new"));

  return (
    <Link
      href="/settings"
      aria-label="API 키 설정 열기"
      // 폰에서는 글자를 떼고 44px 원형으로 — 390px 화면에서 "🔑 API 키"는
      //   아래에 붙는 버튼 바와 층이 겹칠 만큼 넓다.
      className={`fixed ${aboveTabBar ? "bottom-[calc(6.5rem+env(safe-area-inset-bottom))]" : "bottom-5"} right-5 z-30 grid h-12 w-12 place-items-center rounded-full border border-line bg-surface/95 text-sm font-medium text-ink-soft shadow-lift backdrop-blur transition hover:border-brand-300 hover:text-ink sm:flex sm:h-auto sm:w-auto sm:items-center sm:gap-2 sm:px-4 sm:py-2.5`}
    >
      <KeyRound aria-hidden size={18} strokeWidth={1.75} />
      <span className="hidden sm:inline">API 키</span>
      {incomplete && (
        <span
          aria-hidden
          // 아이콘만 남는 폰에서는 점을 글자 옆이 아니라 버튼 오른쪽 위에 올린다.
          className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-red-500 sm:static sm:ml-0.5 sm:inline-block"
        />
      )}
      {incomplete && <span className="sr-only">(설정되지 않은 키 있음)</span>}
    </Link>
  );
}
