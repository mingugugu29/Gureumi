// [커뮤니티] 이미 올린 내 글에 사진 더 붙이기 — 쓴 사람만. (2026-11-18 오너: "커뮤니티에 사진을 추가할 수 있게")
//
// 흐름은 올리기와 같다: 사진은 먼저 /api/community/photos 로 한 장씩 올리고(안 붙음), 여기서는 **경로만** 받아 붙인다.
// 🔒 신원은 쿠키뿐. 남의 글·없는 글은 똑같이 404. 사진은 "내가 올렸고 아직 안 붙은" 것만, 글당 6장까지(SQL 함수가 잠그고 확인).
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { attachMyRoutePhotos } from "@/lib/communityDb";
import { isPhotoPath, PHOTOS_MAX } from "@/modules/community/post";
import { readGuestId } from "@/modules/party/guestSession";
import { communityErrorResponse, sameOriginOnly } from "../../../errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ATTACH_LIMIT = { limit: 10, windowMs: 60_000 };
const NOT_FOUND = () => NextResponse.json({ error: "글을 찾을 수 없어요." }, { status: 404 });

const bodySchema = z.object({
  photos: z.array(z.string().refine(isPhotoPath)).min(1).max(PHOTOS_MAX),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const blocked = sameOriginOnly(req);
  if (blocked) return blocked;
  if (!req.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "JSON 으로 보내 주세요." }, { status: 415 });
  }
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NOT_FOUND();
  const author = await readGuestId();
  if (!author) return NOT_FOUND();

  const limited = rateLimit(`community-attach:${clientIp(req)}`, ATTACH_LIMIT);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "너무 빨리 올리고 있어요. 잠시 후 다시 해 주세요." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON 형식 오류" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "요청 형식 오류" }, { status: 400 });

  try {
    const count = await attachMyRoutePhotos(author, id, parsed.data.photos);
    return NextResponse.json({ count });
  } catch (error) {
    return communityErrorResponse(error);
  }
}
