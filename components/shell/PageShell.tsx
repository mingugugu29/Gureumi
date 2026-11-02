"use client";

// [셸] 화면 하나를 감싸는 껍데기 — 상단 헤더 + 들어오는 전환. (V5-모바일 흐름)
//
// 쓰는 법:
//   <PageShell header={<AppHeader title="…" back={{ href: "…" }} />}>
//     <div className="mx-auto max-w-6xl px-4 py-8">…본문…</div>
//   </PageShell>
//
// 헤더를 prop 으로 받는 이유: 헤더도 같이 미끄러져야 한다. 본문만 움직이면
//   헤더가 제자리에 못 박힌 액자처럼 보여 "한 화면이 넘어간" 느낌이 깨진다.
import { useEffect, useState, type ReactNode } from "react";
import { consumeDirection, enterClass } from "@/modules/shell/navDirection";

export interface PageShellProps {
  /** 보통 <AppHeader />. 흐름 밖 화면이면 생략해도 된다. */
  header?: ReactNode;
  children: ReactNode;
}

export default function PageShell({ header, children }: PageShellProps) {
  // 처음 값은 **방향 없는 기본 전환**이다. 서버 렌더링에도 이 값이 나가므로
  //   하이드레이션 불일치가 없고, JS가 늦어도 화면이 투명하게 멈추지 않는다.
  const [enter, setEnter] = useState("page-shell");

  useEffect(() => {
    // sessionStorage 는 브라우저에만 있다 — 그려진 뒤에 읽는다.
    // 두 애니메이션 모두 opacity 0 에서 시작하므로, 여기서 바뀌어도 눈에 안 띈다.
    setEnter(enterClass(consumeDirection()));
  }, []);

  return (
    <div className={enter}>
      {header}
      {children}
    </div>
  );
}
