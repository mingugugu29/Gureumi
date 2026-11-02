// [설정] 브라우저가 런타임에 받아가는 **공개** 지도 설정. (S1)
//
// 여기에 담기는 값은 secret=false 인 것뿐이다.
//   - 지도 브라우저 키: 어차피 <script src> 쿼리로 노출되는 값이다.
//     실제 보호는 Google Cloud의 **HTTP 리퍼러 제한**이 한다(값 숨김이 아니라).
//   - Map ID: 공개 식별자.
// 비밀키는 이 라우트를 통해 절대 나가지 않는다.
import { NextResponse } from "next/server";
import { resolveKey } from "@/modules/settings/keyStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    browserKey: resolveKey("GOOGLE_MAPS_BROWSER_KEY"),
    mapId: resolveKey("GOOGLE_MAPS_MAP_ID"),
  });
}
