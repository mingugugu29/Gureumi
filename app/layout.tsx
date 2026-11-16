import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
// 글래스 디자인 층(2026-11-16). 순서가 중요하다 — globals(Tailwind) 뒤라야 같은 이름의 유틸리티를 이긴다.
import "@/styles/tokens.css";
import "@/styles/background.css";
import "@/styles/glass.css";
import "@/styles/buttons.css";
import "@/styles/tabbar.css";
import "@/styles/autocomplete.css";
import { APP_DESCRIPTION, APP_NAME } from "@/modules/brand";
import DreamSky from "@/components/home/DreamSky";
import ThemeToggle from "@/components/shell/ThemeToggle";
import { SEOUL, THEME_PREF_KEY, themePhaseAt } from "@/modules/theme/phase";
import KeySettings from "@/components/settings/KeySettings";
import SettingsLauncher from "@/components/settings/SettingsLauncher";
import { SKIP_COOKIE, setupState } from "@/modules/settings/gate";
import { isSettingsEnabled } from "@/modules/settings/keyStore";

export const metadata: Metadata = {
  // 화면마다 제목을 주고, 안 주면 앱 이름만 뜬다. 이름의 출처는 `modules/brand.ts` 하나다.
  title: { default: APP_NAME, template: `%s — ${APP_NAME}` },
  description: APP_DESCRIPTION,
  // 아이폰 "홈 화면에 추가" 시 주소창 없이 앱처럼 열리고, 이름이 구르미로 붙는다.
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};

/**
 * 폰 화면 기준 설정. (V5-모바일)
 *
 * - `maximumScale` 을 **일부러 두지 않는다**: 확대를 막으면 글씨가 작아 보이는 사람이
 *   손을 쓸 방법이 없어진다. 접근성 문제라 "디자인이 깨져서"는 이유가 되지 않는다.
 * - `viewportFit: "cover"` 는 노치 있는 아이폰에서 화면 끝까지 쓰되,
 *   가려지면 안 되는 요소는 globals.css 의 `.pb-safe` 로 피한다.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#eef1f6", // styles/tokens.css --background
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // [S2] 키가 비어 있으면 앱 대신 설정 화면을 먼저 보여준다(개발 환경에서만).
  // 리다이렉트가 아니라 **자리를 바꿔 끼우는** 방식이라 주소가 그대로 유지되고,
  // 키를 넣고 router.refresh() 하면 원래 가려던 화면이 그 자리에 나타난다.
  const skipped = (await cookies()).get(SKIP_COOKIE)?.value === "1";
  const gate = setupState(skipped);

  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* 첫 그림 전에 테마를 정한다 — 안 그러면 라이트가 번쩍였다 다크로 바뀐다.
            저장된 선택이 없으면 기기 설정(prefers-color-scheme)을 따른다. */}
        <script
          dangerouslySetInnerHTML={{
            // 2026-11-16: 기본 "자동" — 시간에 따라 일출·낮·일몰·밤(modules/theme/phase.ts). 함수 소스를 그대로 넣는다.
            //   예전 키("theme")는 읽지 않는다 — 예전 토글로 눌러 둔 값 때문에 자동이 안 되면 안 된다(오너: 기본은 자동).
            __html: `try{var p=localStorage.getItem("${THEME_PREF_KEY}");p=(p==="light"||p==="dark")?p:"auto";var ph=(${themePhaseAt.toString()})(Date.now(),${SEOUL.lat},${SEOUL.lng},new Date().getTimezoneOffset());var dk=p==="dark"||(p==="auto"&&(ph==="night"||ph==="sunset"));var el=document.documentElement;if(dk)el.classList.add("dark");el.setAttribute("data-phase",p==="auto"?ph:(dk?"night":"day"))}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen font-sans text-ink antialiased">
        {/* 꿈결 하늘 — **모든 화면 뒤에** 깔린다. (2026-11-02 오너 지시로 전 화면 적용)
            레이아웃에 두는 이유: 화면마다 붙이면 빠뜨리는 화면이 생기고, 화면을 넘길 때
            배경이 **다시 그려져 깜빡인다**. 여기 두면 배경은 가만히 있고 내용만 바뀐다.
            body 에 bg-paper 를 주지 않는 것도 같은 이유 — 크림색이 하늘을 덮어 버린다. */}
        <DreamSky />
        <ThemeToggle />

        {gate.blocked ? (
          <KeySettings
            setupMode
            missingRequired={gate.missingRequired}
            missingRecommended={gate.missingRecommended}
          />
        ) : (
          <>
            {children}
            {/* 관문을 지난 뒤에도 키를 고칠 입구는 항상 보이게 둔다(개발 환경만). */}
            {isSettingsEnabled() && (
              <SettingsLauncher incomplete={gate.incomplete} />
            )}
          </>
        )}
      </body>
    </html>
  );
}
