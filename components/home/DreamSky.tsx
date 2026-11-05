// [셸] 꿈결 배경 — 라벤더 하늘 · 떠오르는 해 · 안개 구름. (2026-11-02 디자인 레퍼런스)
//
// 왜 CSS 로 그리나
//   레퍼런스는 남의 3D 일러스트다. **제품에 그 그림을 박을 수는 없다**(저작권).
//   그래서 거기서 읽은 것만 옮긴다 — 위에서 아래로 번지는 하늘, 지평선의 빛,
//   가장자리로 갈수록 흐려지는 안개, 전부 둥근 형태.
//   덤으로 이미지가 아니라서 **무게가 0**이고 어떤 화면 크기에도 늘어난다.
//
// `aria-hidden` + `pointer-events-none`: 읽을 내용이 아니고 눌릴 일도 없다.
//   WeatherScene 과 같은 규칙이다(배경은 내용 위로 올라오지 않는다).
//
// z 순서: **DreamSky(-z-20) < WeatherScene(-z-10) < 내용**.
//   날씨가 하늘을 덮어써야 "오늘 비 온다"가 보인다. 반대로 쌓으면 하늘이 날씨를 가린다.
//
// 📍 app/layout.tsx 에서 **한 번만** 마운트한다. 화면마다 붙이면 넘길 때 배경이 깜빡인다.
export default function DreamSky() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-20 overflow-hidden"
    >
      {/* 하늘 — 위 라벤더에서 아래 크림으로. 레퍼런스의 세로 흐름 그대로다. */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,var(--sky-top)_0%,var(--sky-mid)_35%,var(--sky-low)_62%,var(--sky-bottom)_100%)]" />

      {/* 떠오르는 해 — 지평선에 반쯤 걸친 큰 원. 레퍼런스에서 화면을 지배하던 것. */}
      <div className="absolute left-1/2 top-[14%] h-[58vmin] w-[58vmin] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgb(var(--sun-core))_0%,rgb(var(--sun-core)/0.75)_45%,rgb(var(--sun-core)/0)_70%)] blur-[2px]" />

      {/* 구름 — 흰 덩어리를 흐리게. 셋만 둔다, 많아지면 배경이 시끄러워진다. */}
      <div className="absolute left-[-8%] top-[22%] h-40 w-72 rounded-full bg-[rgb(var(--cloud)/0.55)] blur-3xl" />
      <div className="absolute right-[-10%] top-[12%] h-48 w-80 rounded-full bg-[rgb(var(--cloud)/0.5)] blur-3xl" />
      <div className="absolute left-[20%] top-[44%] h-32 w-96 rounded-full bg-[rgb(var(--cloud)/0.4)] blur-3xl" />

      {/* 아래쪽 안개 — 본문이 지평선 위에 떠 있는 것처럼 보이게 바닥을 눕힌다. */}
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-[linear-gradient(to_top,var(--sky-bottom)_0%,transparent_100%)]" />
    </div>
  );
}
