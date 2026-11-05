"use client";

// [홈] 여행 루트 플래너로 들어가는 **포털**. (2026-11-02 디자인 레퍼런스)
//
// 홈 자체는 서버 컴포넌트인데 이 카드만 클라이언트인 이유:
//   떠나기 전에 **전환 방향**을 남겨야 다음 화면이 오른쪽에서 들어온다(navDirection).
//   그 한 줄 때문에 홈 전체를 "use client" 로 만들 이유는 없다.
//
// 왜 "포털" 인가: 레퍼런스에서 길 위에 떠 있던 빛나는 타원이 **다음 칸으로 가는 문**이었다.
//   이 앱에서 그 역할을 하는 건 이 버튼 하나뿐이라, 화면에서 제일 빛나야 할 것도 이것이다.
import Link from "next/link";
import { markDirection } from "@/modules/shell/navDirection";

export default function HomeEntry() {
  return (
    <Link
      href="/trip/new"
      onClick={() => markDirection("forward")}
      className="group relative mt-8 block overflow-hidden rounded-[1.75rem] bg-surface/70 p-[1.5px] shadow-dream backdrop-blur-sm transition hover:shadow-portal"
    >
      {/* 테두리 글로우 — 민트에서 보라로. 레퍼런스 포털의 두 색이다.
          테두리를 border 로 그리지 않고 **배경 그라데이션 + 안쪽 카드**로 만든 이유:
          border 는 그라데이션을 못 받는다. 1.5px 패딩이 테두리 두께가 된다. */}
      <span
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(120deg,#7FE3D4_0%,#A86BE8_55%,#EBD6E4_100%)] opacity-70 transition group-hover:opacity-100"
      />

      <span className="relative flex items-center justify-between gap-4 rounded-[1.65rem] bg-[linear-gradient(135deg,rgba(255,255,255,0.94)_0%,rgba(248,240,230,0.9)_100%)] px-5 py-5">
        <span className="min-w-0">
          <span className="block text-lg font-bold tracking-tightish text-dream-ink">
            새 여행 만들기
          </span>
          <span className="mt-1 block text-xs text-dream-muted-ink">
            여행지와 날짜만 정하면 일정표가 열려요
          </span>
        </span>

        {/* 둥근 빛 — 레퍼런스의 포털을 작게 줄인 것 */}
        <span
          aria-hidden
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle,#FFFFFF_0%,#E3D4F5_60%,#A86BE8_100%)] text-dream-ink shadow-[0_0_18px_-2px_rgba(168,107,232,0.8)] transition group-hover:translate-x-0.5"
        >
          →
        </span>
      </span>
    </Link>
  );
}
