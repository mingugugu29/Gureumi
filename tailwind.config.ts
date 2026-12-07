import type { Config } from "tailwindcss";

// 디자인 토큰 — **꿈결(dream)** 팔레트. (2026-11-02 오너 디자인 레퍼런스 전면 적용)
//
// 원래는 모던 미니멀(오프화이트/잉크블랙/인디고)이었다. 홈에만 입혔던 꿈결 색을
//   오너 지시로 **전 화면에 넓혔다**(2026-11-02).
//
// 넓히는 방법으로 "화면마다 dream-* 클래스를 박는 것" 대신 **토큰 값 자체를 갈아끼웠다.**
//   이유: 화면이 20개 가까이 되는데 클래스를 일일이 바꾸면 ① 빠뜨린 화면이 생기고
//   ② 나중에 색을 또 바꿀 때 같은 노동을 반복한다. 여기 값만 고치면 전부 따라온다.
//   그래서 아래 이름(paper/ink/muted/line/brand)은 **역할 이름 그대로 두고 값만 보랏빛**이다.
//
// paper(크림 면) / ink(보랏빛 본문) / brand(보라 포인트) / muted(서브 텍스트) / dream(원본 팔레트).
const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./modules/**/*.{ts,tsx}",
    "./stories/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // 다크 모드: 아래 색은 globals.css 의 CSS 변수(:root / .dark)에서 온다.
        surface: "rgb(var(--surface) / <alpha-value>)", // 카드·시트 면 (예전 bg-white)
        paper: {
          DEFAULT: "rgb(var(--paper) / <alpha-value>)", // 기본 면(크림) — 하늘 위에 얹히는 패널
          soft: "rgb(var(--paper-soft) / <alpha-value>)", // 살짝 가라앉은 면(라벤더 기운)
        },
        ink: {
          DEFAULT: "rgb(var(--ink) / <alpha-value>)", // 본문 — 검정 대신 보랏빛. 라벤더 위의 검정은 때처럼 보인다
          soft: "rgb(var(--ink-soft) / <alpha-value>)", // 약한 본문
        },
        muted: {
          DEFAULT: "rgb(var(--muted) / <alpha-value>)", // 서브 텍스트
          soft: "rgb(var(--muted-soft) / <alpha-value>)", // 보조/플레이스홀더
        },
        line: {
          DEFAULT: "rgb(var(--line) / <alpha-value>)", // 기본 보더(라벤더 기운)
          soft: "rgb(var(--line-soft) / <alpha-value>)", // 옅은 구분선
        },
        /*
         * 🆕 dream — 꿈결 팔레트. (2026-11-02 오너가 준 디자인 레퍼런스)
         *
         * 레퍼런스는 UI 시안이 아니라 **3D 드림코어 일러스트**였다(라벤더 하늘,
         *   체크무늬 길, 길 위의 빛나는 포털, 끝의 찻잔 집). 그림을 가져다 쓸 수는 없으니
         *   거기서 **색·빛·둥근 형태**만 뽑아 토큰으로 굳혀 둔다.
         *
         * 2026-11-02 오너 지시로 **전 화면에 적용**됐다 — 위 paper/ink/muted/line/brand 가
         * 전부 이 팔레트에서 뽑은 값이다. 여기는 원본(하늘·해·글로우)을 보관하는 자리다.
         */
        dream: {
          sky: "#CFC3E8", // 위쪽 하늘(라벤더)
          blush: "#EBD6E4", // 중간(연핑크)
          cream: "#F8F0E6", // 아래(크림) — 해가 닿는 지평선
          sun: "#FFF6E0", // 해/달의 속
          mint: "#7FE3D4", // 포털 글로우(차가운 쪽)
          violet: "#A86BE8", // 포털 글로우(따뜻한 쪽)
          ink: "#4A3C63", // 이 팔레트 위에서 읽히는 본문색(검정은 너무 셈)
          "muted-ink": "#7E6E99", // 같은 계열 서브 텍스트 (케밥 표기 — text-dream-muted-ink)
        },
        brand: {
          // 2026-11-16 글래스 디자인: 값은 전부 styles/tokens.css 변수(iOS 파랑, 상태 표시용 포인트).
          50: "rgb(var(--brand-50) / <alpha-value>)",
          100: "rgb(var(--brand-100) / <alpha-value>)",
          200: "rgb(var(--brand-200) / <alpha-value>)",
          300: "rgb(var(--brand-300) / <alpha-value>)",
          400: "rgb(var(--brand-400) / <alpha-value>)",
          500: "rgb(var(--brand-500) / <alpha-value>)",
          600: "rgb(var(--brand-600) / <alpha-value>)",
          700: "rgb(var(--brand-700) / <alpha-value>)",
        },
        // 상태 색 — 켜짐·증가·감소. 화면을 칠하지 말고 점·숫자에만.
        status: {
          on: "rgb(var(--status-on) / <alpha-value>)",
          up: "rgb(var(--status-up) / <alpha-value>)",
          down: "rgb(var(--status-down) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: [
          "Pretendard Variable",
          "Pretendard",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      // 반경·그림자도 styles/tokens.css 변수 — 유리 카드는 크게 둥글고 그림자는 거의 없다.
      borderRadius: {
        xl: "var(--radius-control)",
        "2xl": "var(--radius-card)",
        "3xl": "var(--radius-sheet)",
      },
      boxShadow: {
        soft: "var(--glass-shadow)",
        lift: "var(--glass-shadow)",
        dream: "var(--glass-shadow)",
        portal: "0 0 0 1px rgb(255 255 255 / 0.6), var(--glass-shadow)",
      },
      letterSpacing: {
        tightish: "-0.011em",
      },
    },
  },
  plugins: [],
};

export default config;
