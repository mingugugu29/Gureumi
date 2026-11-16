// [여행루트] 이동수단 라인 아이콘 — 도보·차. (2026-11-16 lucide 아이콘 전환)
// modules/trip/travel.ts 의 emoji 는 문자열이 필요한 곳(지도 말풍선 등)을 위해 남기고,
//   화면 버튼·구간 안내는 이 컴포넌트를 쓴다.
import { Car, Footprints, type LucideProps } from "lucide-react";
import type { TravelMode } from "@/modules/trip/travel";

export default function TravelModeIcon({ mode, ...props }: { mode: TravelMode } & LucideProps) {
  const Icon = mode === "drive" ? Car : Footprints;
  return <Icon aria-hidden size={14} strokeWidth={1.5} {...props} />;
}
