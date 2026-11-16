"use client";

// [홈] 여행 루트 플래너로 들어가는 입구 카드. (2026-11-02 디자인 레퍼런스 → 2026-11-16 글래스 디자인)
//
// 홈 자체는 서버 컴포넌트인데 이 카드만 클라이언트인 이유:
//   떠나기 전에 **전환 방향**을 남겨야 다음 화면이 오른쪽에서 들어온다(navDirection).
//   그 한 줄 때문에 홈 전체를 "use client" 로 만들 이유는 없다.
//
// 글래스 디자인(11-16): 예전의 민트·보라 빛나는 테두리 대신 유리 카드(styles/glass.css) +
//   오른쪽의 원형 유리 버튼. 이 화면에서 누를 곳은 여기 하나라, 제일 밝은 유리도 여기다.
//   글자는 테마 변수(text-ink/muted) — 유리는 다크 모드에서 어두워지므로 고정색을 쓰면 안 된다.
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { markDirection } from "@/modules/shell/navDirection";

export default function HomeEntry() {
  return (
    <Link
      href="/trip/new"
      onClick={() => markDirection("forward")}
      className="glass-card group mt-8 flex items-center justify-between gap-4 px-5 py-5 transition active:scale-[0.99]"
    >
      <span className="min-w-0">
        <span className="block text-lg font-semibold tracking-tightish text-ink">
          새 여행 만들기
        </span>
        <span className="mt-1 block text-xs text-muted">
          여행지와 날짜만 정하면 일정표가 열려요
        </span>
      </span>

      <span
        aria-hidden
        className="btn-solid h-11 w-11 shrink-0 transition group-hover:translate-x-0.5"
      >
        <ArrowRight size={18} strokeWidth={1.75} />
      </span>
    </Link>
  );
}
