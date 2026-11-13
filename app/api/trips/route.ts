// [여행루트] 여행 저장(새로) · 내 여행 목록. Supabase 0005 함수를 부른다.
//
// 신원은 httpOnly 쿠키(trip_guest)로만 정한다. 처음 저장하는 사람에게 쿠키가 없으면 여기서 발급한다 —
//   그래야 다음에 이 브라우저로 와서 "내 여행"을 열 수 있다.
import { NextResponse } from "next/server";
import { createGuestId } from "@/modules/party/identity";
import { readGuestId, setGuestCookie } from "@/modules/party/guestSession";
import { listMyTrips, saveTrip } from "@/lib/tripStore";
import { readSaveBody, storeErrorResponse } from "@/lib/tripApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const guestId = await readGuestId();
  // 쿠키가 없으면 저장한 여행도 없다 — DB 에 물어볼 필요가 없다.
  if (!guestId) return NextResponse.json({ trips: [] });
  try {
    return NextResponse.json({ trips: await listMyTrips(guestId) });
  } catch (error) {
    return storeErrorResponse(error);
  }
}

export async function POST(req: Request) {
  const read = await readSaveBody(req);
  if (read.error) return read.error;
  const existing = await readGuestId();
  const guestId = existing ?? createGuestId();
  try {
    const result = await saveTrip({
      tripId: null,
      guestId,
      expectedUpdatedAt: null,
      force: false,
      payload: read.body.trip,
    });
    const res = NextResponse.json(result, { status: 201 });
    return existing ? res : setGuestCookie(res, guestId);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
