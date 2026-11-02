// [설정] API 키 입력 화면. **개발 환경 전용** — 배포본에서는 404. (S1)
import { notFound } from "next/navigation";
import KeySettings from "@/components/settings/KeySettings";
import { isSettingsEnabled } from "@/modules/settings/keyStore";

export const metadata = {
  title: "API 키 설정 — 여행 루트 플래너",
};

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  // 배포본에 실수로 올라가도 화면 자체가 존재하지 않게 한다.
  if (!isSettingsEnabled()) notFound();
  return <KeySettings />;
}
