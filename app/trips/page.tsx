// [내 여행] 예전 주소 — 마이페이지(/me)로 합쳤다. (2026-11-17 오너: 마이페이지에서 내 여행·내 글·내 정보를 같이)
// 즐겨찾기·공유된 옛 링크가 깨지지 않게 남겨 두고 옮겨 보낸다.
import { redirect } from "next/navigation";

export default function MyTripsPage() {
  redirect("/me");
}
