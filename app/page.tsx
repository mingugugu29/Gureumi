// 표지 — 앱을 열면 보이는 **한 화면짜리 첫인상**. (2026-11-04 오너 지시)
//
// 그전에는 여기가 평범한 홈이었다: 제목 + 포털 버튼 + 샘플 링크 + v1 입구가
//   위에서 아래로 쌓여 있었다. 기능은 다 있었지만 **앱 이름이 어디에도 없었고**,
//   첫 화면이 목록처럼 생겨서 "이게 무슨 앱인지"를 말해 주는 자리가 없었다.
//
// 그래서 표지가 하는 일은 셋뿐이다 — 이 셋 말고는 아무것도 더하지 않는다.
//   ① 누구인지 (구르미 + 이름)
//   ② 뭘 하는 앱인지 (한 줄)
//   ③ 어디로 가는지 (시작 버튼 하나 + 샘플 먼저 보기)
//
// 📏 **한 화면에 들어가야 한다.** 표지가 스크롤되면 그건 표지가 아니라 그냥 페이지다.
//   그래서 캐릭터 크기를 `vmin` 으로 재고(CoverGurumi), 세로 간격도 화면 높이에 따라
//   줄어드는 값을 쓴다. 낮은 폰에서 버튼이 접히지 않는 것까지가 이 화면의 요건이다.
//
// 서버 컴포넌트다. 표지가 하는 일은 **길을 보여주는 것**뿐이라 상태가 없다.
//   움직이는 건 캐릭터 하나뿐이고 그것만 클라이언트다(CoverGurumi).
//
// 🎨 글자색은 `text-ink` / `text-muted` 다 — `text-dream-ink` 가 **아니다.**
//   둘은 라이트 모드에서 **값이 같지만**(둘 다 #4A3C63), `dream-*` 은 팔레트 원본이라
//   고정 hex 이고 `ink`/`muted` 는 테마를 따라 도는 CSS 변수다. 표지 글자는 하늘
//   배경 위에 바로 얹히므로, 고정 hex 를 쓰면 **다크 모드에서 글자가 배경에 묻힌다**
//   (2026-11-04 표지를 만들고 처음 띄웠을 때 실제로 그랬다 — 어두운 보라 위 어두운 보라).
//   ⚠️ 반대로 `HomeEntry` 안쪽은 **고정된 밝은 카드 위**라 거기는 `dream-ink` 가 맞다.
//   기준은 "배경이 테마를 따라 도는가"다.
import Link from "next/link";
import CoverGurumi from "@/components/home/CoverGurumi";
import HomeEntry from "@/components/home/HomeEntry";
import { APP_NAME, APP_TAGLINE } from "@/modules/brand";

// 제목을 **일부러 적지 않는다.** 적으면 layout 의 template 이 이름을 한 번 더 붙여
//   "구르미 — 구르미" 가 된다. 비워 두면 `default` 인 앱 이름만 뜬다(brand.ts 주석).

export default function CoverPage() {
  return (
    <main className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col px-6 lg:max-w-lg">
      {/* 위아래 여백을 flex 로 나눠 가진다 — 고정 패딩으로 가운데를 맞추면
          화면 높이가 조금만 달라져도 아래가 잘리거나 위가 휑해진다. */}
      <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
        <CoverGurumi />

        <h1 className="mt-5 text-[2.5rem] font-bold leading-none tracking-tightish text-ink lg:text-[3rem]">
          {APP_NAME}
        </h1>

        {/* 이름 바로 아래가 가장 많이 읽히는 자리다. 기능 나열이 아니라
            **무슨 장면인지**를 적는다 — "일행이랑 같이"가 이 앱의 전부다. */}
        <p className="mt-3 text-[1.0625rem] font-medium leading-snug text-ink">
          {APP_TAGLINE}
        </p>
        <p className="mt-2 max-w-[19rem] break-keep text-sm leading-relaxed text-muted">
          여행지와 날짜만 정하면 Day별 일정표가 열려요.
          <br className="hidden sm:inline" /> 링크 하나로 일행을 부르면 됩니다.
        </p>
      </div>

      {/* 길 — 화면 아래쪽에 붙인다. 표지에서 손가락이 닿는 곳은 아래다.

          아래 여백을 `pb-safe pb-8` 로 쓰지 않는 이유: 둘 다 `padding-bottom` 이라
            **서로 다툰다.** `.pb-safe` 가 이겨서 노치 없는 기기에서는 0 이 되고,
            마지막 줄이 화면 맨 끝에 딱 붙는다(2026-11-04 실제로 그랬다).
            globals.css 가 `.pb-safe` 옆에 적어 둔 경고와 같은 함정이라, 한 선언으로 합친다. */}
      <div className="shrink-0 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <HomeEntry />

        {/* 샘플은 **버튼이 아니라 글자**다. 버튼을 둘 두면 처음 온 사람이
            어디를 눌러야 하는지 고민하게 된다 — 표지에서 고민할 일은 없어야 한다. */}
        <p className="mt-4 text-center">
          <Link
            href="/trip/demo"
            className="text-sm font-medium text-muted underline-offset-4 transition hover:text-ink hover:underline"
          >
            둘러보기 — 전주 1박2일 샘플
          </Link>
          <span aria-hidden className="mx-2 text-muted/60">·</span>
          {/* 저장한 여행으로 가는 길. 표지는 한 화면이라 목록을 여기 펼치지 않는다 — 글자 링크 하나만. */}
          <Link
            href="/trips"
            className="text-sm font-medium text-muted underline-offset-4 transition hover:text-ink hover:underline"
          >
            내 여행
          </Link>
        </p>

        {/* v1 로 가는 길. 표지에서 제일 작지만 **숨기지는 않는다** — 아직 동작하는
            기능이고, 주소를 직접 쳐야만 갈 수 있으면 그건 길이 없는 것이다(§5). */}
        <p className="mt-5 text-center text-xs text-muted/80">
          하루짜리 데이트 코스를 찾고 있다면{" "}
          <Link
            href="/date-course"
            className="font-medium text-muted underline-offset-4 transition hover:text-ink hover:underline"
          >
            ✨ 무드로 추천받기
          </Link>
        </p>
      </div>
    </main>
  );
}
