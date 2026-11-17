// [커뮤니티] 내 글 내리기 — 쓴 사람만. 사진 파일도 같이 지운다. (2026-11-17)
import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteMySharedRoute } from "@/lib/communityDb";
import { readGuestId } from "@/modules/party/guestSession";
import { communityErrorResponse, sameOriginOnly } from "../../errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = () => NextResponse.json({ error: "글을 찾을 수 없어요." }, { status: 404 });

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const blocked = sameOriginOnly(req);
  if (blocked) return blocked;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NOT_FOUND();
  const author = await readGuestId();
  // 쿠키가 없거나 남의 글이면 똑같이 404 — 글이 있는지, 누구 글인지 알려 주지 않는다
  if (!author) return NOT_FOUND();
  try {
    const ok = await deleteMySharedRoute(author, id);
    return ok ? new NextResponse(null, { status: 204 }) : NOT_FOUND();
  } catch (error) {
    return communityErrorResponse(error);
  }
}
