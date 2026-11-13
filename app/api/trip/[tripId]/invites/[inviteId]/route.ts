// [여행루트] 초대 링크 폐기. (V5-b)
//
// 폐기는 행을 지우지 않고 revoked_at 을 찍는다(스키마 0004 주석) —
//   "누가 언제 끊었는지"가 남아야 한다. 그래서 응답도 지워진 걸 알리는 204 가 아니라
//   **폐기 시각이 찍힌 링크 한 줄**을 돌려준다. 화면이 그걸 그대로 목록에 반영한다.
//
// 재발급은 별도 엔드포인트를 두지 않았다 — 화면이 **폐기 → 발급 순서로** 두 번 부른다.
//   순서를 그렇게 정한 이유: 발급이 먼저면 중간에 실패했을 때 쓸 수 있는 링크가 둘 남는다.
//   폐기가 먼저면 최악의 경우 "링크가 없는 상태"가 되고, 그건 오너가 한 번 더 누르면 끝난다.
//   끊으려던 링크가 살아 있는 쪽이 더 나쁘다.
import { NextResponse } from "next/server";
import { can } from "@/modules/party/permissions";
import { resolveTripRole } from "@/modules/party/tripAccess";
import { revokeInvite } from "@/modules/party/partyRepo";
import { storeErrorResponse } from "@/lib/tripApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ tripId: string; inviteId: string }> },
) {
  const { tripId, inviteId } = await params;
  try {
    return await revoke(tripId, inviteId);
  } catch (error) {
    return storeErrorResponse(error);
  }
}

async function revoke(tripId: string, inviteId: string) {
  const role = await resolveTripRole(tripId);
  if (!role) {
    return NextResponse.json({ error: "여행을 찾을 수 없어요" }, { status: 404 });
  }
  if (!can(role, "invite:manage")) {
    return NextResponse.json(
      { error: "초대 링크는 주최자만 관리할 수 있어요" },
      { status: 403 },
    );
  }

  // tripId 를 같이 넘긴다 — id 만으로 끊으면 남의 여행 링크도 끊을 수 있다(inviteStore 주석).
  const invite = await revokeInvite(tripId, inviteId);
  if (!invite) {
    return NextResponse.json({ error: "링크를 찾을 수 없어요" }, { status: 404 });
  }

  return NextResponse.json({ invite });
}
