// 홈 — 앱을 열면 보이는 첫 화면. **여행 루트 플래너가 주인공이다.**
//
// 2026-11-02 오너 지시("뒤집어")로 v1 데이트 코스 홈과 자리를 바꿨다.
//   그 전까지 `/` 는 v1 화면이었고, v2 입구는 그 위에 얹은 카드 하나였다.
//   v2 가 주력인데 첫 화면이 v1 이면, 앱을 처음 여는 사람에게는 **다른 앱**으로 보인다.
//   v1 은 아직 쓸 수 있는 기능이라 지우지 않고 `/date-course` 로 옮겼다
//   (V4 때는 그 폴더만 지우면 된다 — 체크포인트 §4).
//
// 그리고 같은 날 받은 **디자인 레퍼런스**(드림코어 3D 일러스트)를 여기 입혔다.
//   배경(DreamSky)은 같은 날 **레이아웃으로 올려 전 화면에 깔았다**. 여기 남은 건 포털 입구다.
//   그림 자체는 쓰지 않았다 — 색·빛·형태만 CSS 로 옮겼다.
//
// 서버 컴포넌트다. 여기서 할 일은 **길을 보여주는 것**뿐이라 상태가 없다.
//   v1 홈은 상태가 잔뜩인 "use client" 화면이었는데, 그게 첫 화면일 이유가 없었다.
import Link from "next/link";
import HomeEntry from "@/components/home/HomeEntry";

export const metadata = {
  title: "여행 루트 플래너",
};

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-5 pb-20 pt-14 lg:max-w-lg lg:pt-24">
      <header>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/60 px-3 py-1 text-xs font-medium text-dream-ink backdrop-blur-sm">
          ✈️ 함께 짜는 여행 루트
        </span>
        {/* 레퍼런스가 검정을 한 군데도 안 썼다 — 라벤더 위의 검정은 때처럼 보인다.
              그래서 본문색도 같은 보랏빛 계열(dream.ink)로 내린다. */}
        <h1 className="mt-4 text-[2rem] font-bold leading-[1.25] tracking-tightish text-dream-ink lg:text-[2.4rem]">
          여행 일정,
          <br />
          일행이랑 같이 짜요
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-dream-muted-ink">
          여행지와 날짜만 정하면 Day별 일정표가 만들어져요. 링크 하나로 일행을
          불러서 장소를 담고, 좋은 곳에 👍 를 모으면 됩니다.
        </p>
      </header>

      {/* 입구 — 여기서부터 아래 화면들을 전부 폰 안에서 갈 수 있다. */}
      <HomeEntry />

      {/* 아직 만든 여행이 없는 사람에게 "뭐가 만들어지는지" 보여 줄 길.
            V4 에서 저장이 붙으면 이 자리는 **내 여행 목록**이 된다. */}
      <section className="mt-7">
        <h2 className="text-xs font-medium tracking-tightish text-dream-muted-ink">
          먼저 둘러보기
        </h2>
        <Link
          href="/trip/demo"
          className="mt-2 flex items-center justify-between gap-4 rounded-2xl bg-white/55 px-5 py-4 shadow-dream backdrop-blur-sm transition hover:bg-white/75"
        >
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-dream-ink">
              샘플 여행 — 전주 1박2일
            </span>
            <span className="mt-0.5 block text-xs text-dream-muted-ink">
              완성된 일정표를 눌러서 만져 볼 수 있어요
            </span>
          </span>
          <span aria-hidden className="shrink-0 text-dream-muted-ink">
            →
          </span>
        </Link>
      </section>

      {/* 길 — 레퍼런스의 체크무늬 돌길. 여기서는 "아래에 더 있다"는 신호이자
            v1 로 넘어가는 경계다. 장식이 자리만 차지하지 않게 구분선 역할을 겸한다. */}
      <div
        aria-hidden
        className="mx-auto mt-9 h-5 w-40 rounded-full bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.85)_0_14px,rgba(255,255,255,0.25)_14px_28px)] blur-[0.3px]"
      />

      {/* v1 로 가는 길. 작게 두되 **숨기지는 않는다** — 아직 동작하는 기능이고,
            주소를 직접 쳐야만 갈 수 있으면 그건 길이 없는 것이다(§5). */}
      <section className="mt-6 text-center">
        <h2 className="text-xs text-dream-muted-ink">
          하루짜리 데이트 코스를 찾고 있다면
        </h2>
        <Link
          href="/date-course"
          className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-dream-ink underline-offset-4 transition hover:underline"
        >
          ✨ 무드로 코스 추천받기
          <span aria-hidden>→</span>
        </Link>
      </section>
    </main>
  );
}
