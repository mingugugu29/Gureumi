// 내 정보 — 닉네임 · 화면 테마 · 바로가기. (2026-11-16 오너 요청)
import MyInfo from "@/components/me/MyInfo";
import { isSettingsEnabled } from "@/modules/settings/keyStore";

export const metadata = { title: "내 정보" };

export default function MePage() {
  return <MyInfo showKeySettings={isSettingsEnabled()} />;
}
