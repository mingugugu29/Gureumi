// 마이페이지 — 내 정보 · 내 여행 · 내가 올린 글 · 이 기기 데이터. (2026-11-16 내 정보 → 2026-11-17 마이페이지)
import MyInfo from "@/components/me/MyInfo";
import { isSettingsEnabled } from "@/modules/settings/keyStore";

export const metadata = { title: "마이페이지" };

export default function MePage() {
  return <MyInfo showKeySettings={isSettingsEnabled()} />;
}
