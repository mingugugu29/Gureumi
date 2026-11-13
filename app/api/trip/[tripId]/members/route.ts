// [여행루트] 일행 목록 조회. (V5-c)
//
// 🔒 권한 규칙: **일행이면 누구나 볼 수 있다.** can() 을 통과시키지 않는 이유는
//   permissions.ts 의 TripAction 이 "통제할 **행위**" 목록이기 때문이다. 목록을 보는 건
//   행위가 아니라 화면의 일부다 — 같이 짜는 사람이 누군지는 보기 전용도 알아야 한다.
//   ("member:manage" 는 권한 변경·내보내기용이고, 그건 V6 이다.)
//
//   그래서 관문은 하나뿐이다: resolveTripViewer 가 null 이면(모르는 여행) 404.
import { NextResponse } from "next/server";
import { listMembers } from "@/modules/party/partyRepo";
import { storeErrorResponse } from "@/lib/tripApi";
import { resolveTripViewer } from "@/modules/party/tripAccess";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tripId: string }> },
) {
  const { tripId } = await params;
  try {
    return await list(tripId);
  } catch (error) {
    return storeErrorResponse(error);
  }
}

async function list(tripId: string) {
  const viewer = await resolveTripViewer(tripId);
  if (!viewer) {
    return NextResponse.json({ error: "여행을 찾을 수 없어요" }, { status: 404 });
  }

  // me 를 같이 돌려주는 이유: 화면이 "어느 줄이 나인지"를 알아야 투표자 표시에서
  //   내 이름 자리에 "나"를 넣을 수 있다(votes.ts 의 설계 결정 ①).
  //   그 판정을 클라이언트가 추측하면 안 된다 — 신원은 서버만 안다.
  return NextResponse.json({
    members: await listMembers(tripId),
    me: {
      actor: viewer.actor,
      role: viewer.role,
      displayName: viewer.displayName,
      joined: viewer.joined,
    },
  });
}
