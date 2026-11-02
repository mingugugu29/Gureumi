import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import DreamSky from "@/components/home/DreamSky";
import KeySettings from "@/components/settings/KeySettings";
import SettingsLauncher from "@/components/settings/SettingsLauncher";
import { SKIP_COOKIE, setupState } from "@/modules/settings/gate";
import { isSettingsEnabled } from "@/modules/settings/keyStore";

export const metadata: Metadata = {
  title: "여행 루트 플래너",
  description:
    "여행지와 날짜만 정하면 Day별 일정표가 만들어집니다. 링크 하나로 일행을 불러 같이 짜세요.",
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
    <html lang="ko">
      <body className="min-h-screen font-sans text-ink antialiased">
        {/* 꿈결 하늘 — **모든 화면 뒤에** 깔린다. (2026-11-02 오너 지시로 전 화면 적용)
            레이아웃에 두는 이유: 화면마다 붙이면 빠뜨리는 화면이 생기고, 화면을 넘길 때
            배경이 **다시 그려져 깜빡인다**. 여기 두면 배경은 가만히 있고 내용만 바뀐다.
            body 에 bg-paper 를 주지 않는 것도 같은 이유 — 크림색이 하늘을 덮어 버린다. */}
        <DreamSky />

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
