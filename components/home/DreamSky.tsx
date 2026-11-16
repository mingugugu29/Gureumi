// [셸] 앱 배경 — 밝고 흐릿한 그라데이션 + 천천히 떠다니는 빛. (2026-11-16 글래스 디자인)
//
// 예전엔 라벤더 하늘·안개 구름(2026-11-02 꿈결)이었다. 이름은 그대로 두고 그림만 바꿨다 —
//   layout 과 다른 화면이 이 컴포넌트 이름을 알고 있어서다.
//
// 왜 CSS 로 그리나: 사진 대신 그라데이션(오너 승인) — 무게 0, 저작권 걱정 없음, 다크 모드는 값만 바꿔 따라온다.
//   색·그림은 styles/background.css 와 styles/tokens.css. 여기는 자리만 잡는다.
//
// `aria-hidden` + `pointer-events-none`: 읽을 내용이 아니고 눌릴 일도 없다.
//   WeatherScene 과 같은 규칙이다(배경은 내용 위로 올라오지 않는다).
//
// z 순서: **DreamSky(-z-20) < WeatherScene(-z-10) < 내용**.
//   날씨가 배경을 덮어써야 "오늘 비 온다"가 보인다. 반대로 쌓으면 배경이 날씨를 가린다.
//
// 📍 app/layout.tsx 에서 **한 번만** 마운트한다. 화면마다 붙이면 넘길 때 배경이 깜빡인다.
export default function DreamSky() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-20 overflow-hidden"
    >
      <div className="app-sky absolute inset-0" />
      <div className="app-glow app-glow--cool absolute left-[-10%] top-[18%] h-64 w-80" />
      <div className="app-glow app-glow--warm absolute right-[-12%] top-[52%] h-72 w-96" />
    </div>
  );
}
