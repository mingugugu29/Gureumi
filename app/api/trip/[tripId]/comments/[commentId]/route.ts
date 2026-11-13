// [여행루트] 일행 코멘트 지우기. 내 글은 나, 남의 글은 주최자만. (2026-11-13)
import { NextResponse } from "next/server";
import { storeErrorResponse } from "@/lib/tripApi";
import { canDeleteComment } from "@/modules/party/comments";
import { deleteComment, findComment } from "@/modules/party/partyRepo";
import { resolveTripViewer } from "@/modules/party/tripAccess";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ tripId: string; commentId: string }> }) {
  const { tripId, commentId } = await params;
  try {
    const viewer = await resolveTripViewer(tripId);
    if (!viewer) return NextResponse.json({ error: "여행을 찾을 수 없어요" }, { status: 404 });

    // tripId 를 같이 건다 — 남의 여행 코멘트 id 를 알아도 이 주소로는 못 지운다.
    const comment = await findComment(tripId, commentId);
    if (!comment) return NextResponse.json({ error: "코멘트를 찾을 수 없어요" }, { status: 404 });
    if (!canDeleteComment(comment, viewer.actor, viewer.role)) {
      return NextResponse.json({ error: "남의 코멘트는 주최자만 지울 수 있어요" }, { status: 403 });
    }

    await deleteComment(tripId, commentId);
    return NextResponse.json({ deleted: commentId });
  } catch (error) {
    return storeErrorResponse(error);
  }
}
