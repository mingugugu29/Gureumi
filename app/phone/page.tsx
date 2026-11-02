// [셸] 갤럭시 S25 울트라 목업 미리보기. **개발 환경 전용** — 배포본에서는 404.
//
// 쓰는 곳: 폰에서 어떻게 보이는지 데스크톱에서 확인할 때, 그리고 화면 흐름을
//   남에게 보여줄 때. 화면을 고치면 여기도 같이 바뀐다(스크린샷이 아니라 진짜 앱이다).
import { notFound } from "next/navigation";
import PhoneFrame, { type PhoneScreen } from "@/components/shell/PhoneFrame";

export const metadata = {
  title: "폰 미리보기 (S25 Ultra) — 여행 루트 플래너",
};

export const dynamic = "force-dynamic";

/** 표지에서 편집기로 넘어간 상태를 그대로 재현하는 샘플 값(전주 1박2일). */
const SAMPLE =
  "place=%EC%A0%84%EC%A3%BC%20%ED%95%9C%EC%98%A5%EB%A7%88%EC%9D%84&lat=35.8150&lng=127.1530&start=2026-11-07&end=2026-11-08";

const SCREENS: PhoneScreen[] = [
  {
    id: "home",
    label: "홈",
    path: "/",
    note: "앱을 열면 보이는 화면. 빛나는 '새 여행 만들기' 카드가 입구다 — 여기서부터 아래 화면들을 전부 폰 안에서 갈 수 있다. 맨 아래 작은 링크로 v1 데이트 코스(/date-course)에 간다.",
  },
  {
    id: "cover",
    label: "표지",
    path: "/trip/new",
    note: "홈의 검은 카드로 들어오는 화면. 상단 ‹ 로 홈에 돌아간다. 아래 버튼은 스크롤을 따라다닌다 — 눌러서 실제로 넘어가 볼 수 있다.",
  },
  {
    id: "editor",
    label: "편집기",
    path: "/trip/demo",
    note: "상단 ‹ 를 누르면 지금 여행 값을 들고 표지로 되돌아간다(왼쪽에서 들어오는 전환).",
  },
  {
    id: "editor-sample",
    label: "편집기(전주)",
    path: `/trip/demo?${SAMPLE}`,
    note: "표지에서 값을 채워 넘어왔을 때의 모습. 제목·날짜가 상단 헤더에 들어간다.",
  },
  {
    id: "editor-editor",
    label: "일행 — 편집 가능",
    path: "/trip/demo?as=editor",
    note: "담기·투표·순서 변경만 된다. 날짜를 못 바꾸는 권한이라 뒤로가기도 그리지 않는다.",
  },
  {
    id: "editor-viewer",
    label: "일행 — 보기 전용",
    path: "/trip/demo?as=viewer",
    note: "투표 수는 보이지만 누를 수 없다. 못 하는 이유를 화면이 먼저 말한다.",
  },
  {
    id: "settings",
    label: "API 키 설정",
    path: "/settings",
    note: "폰 안에서는 우하단 🔑 버튼으로 들어온다 — 그게 설정으로 가는 유일한 입구다. 상단 ‹ 는 직전 화면으로 돌아간다.",
  },
];

export default function PhonePreviewPage() {
  // 배포본에 실수로 올라가도 화면 자체가 존재하지 않게 한다.
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <header className="mb-6 text-center">
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
          📱 폰 미리보기
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tightish text-ink">
          갤럭시 S25 울트라에서 보면
        </h1>
        <p className="mt-2 text-sm text-muted">
          화면 폭 412×915(CSS 뷰포트) 기준. 스크린샷이 아니라 진짜 앱이라,
          프레임 안에서 직접 눌러 넘길 수 있습니다.
        </p>
        <p className="mt-1.5 text-xs text-muted-soft">
          아래 버튼은 <strong className="font-medium">건너뛰기용 지름길</strong>일 뿐입니다 —
          모든 화면은 <strong className="font-medium">홈에서 출발해 폰 안에서만</strong> 갈 수
          있어야 합니다(홈의 입구 카드 → 표지의 다음 버튼 → 편집기, 헤더의 ‹,
          권한 띠의 미리보기, 우하단 🔑).
        </p>
      </header>

      <PhoneFrame screens={SCREENS} />
    </main>
  );
}
