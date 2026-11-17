// [커뮤니티] 올린 루트 목록 / 올리기. (2026-11-17)
//
// 🔒 지키는 것
//   ① 루트(장소 순서)는 본문으로 받지 않는다 — 서버가 DB 의 저장된 여행에서 직접 뜬다(0009).
//      본문에는 tripId·제목·지역·테마·글·사진 경로만. 주최자인지는 SQL 함수가 판정한다.
//   ② 사진은 "내가 올렸고 아직 안 붙은" 것만 붙는다(SQL 함수가 잠그고 확인).
//   ③ 목록은 누구나 본다. 작성자 id 는 내보내지 않는다 — "내 글인가"만.
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { createSharedRoute, listSharedRoutes } from "@/lib/communityDb";
import { BODY_MAX, checkPost, isPhotoPath, PHOTOS_MAX, REGION_MAX, THEMES_MAX, TITLE_MAX } from "@/modules/community/post";
import { readGuestId } from "@/modules/party/guestSession";
import { communityErrorResponse, sameOriginOnly } from "../errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const POST_LIMIT = { limit: 5, windowMs: 60_000 };
const LIST_LIMIT = 30;

// 정리 전 길이는 넉넉히(공백 정리로 줄어든다) — 진짜 상한은 checkPost 가 본다
const postSchema = z.object({
  tripId: z.string().uuid(),
  title: z.string().max(TITLE_MAX * 4),
  region: z.string().max(REGION_MAX * 4),
  themes: z.array(z.string().max(20)).max(THEMES_MAX * 2),
  body: z.string().max(BODY_MAX * 2),
  authorName: z.string().max(100),
  photos: z.array(z.string().refine(isPhotoPath)).max(PHOTOS_MAX),
});

export async function GET() {
  try {
    const viewer = await readGuestId();
    const routes = await listSharedRoutes(viewer, LIST_LIMIT);
    return NextResponse.json({ routes });
  } catch (error) {
    return communityErrorResponse(error);
  }
}

export async function POST(req: Request) {
  const blocked = sameOriginOnly(req);
  if (blocked) return blocked;
  if (!req.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "JSON 으로 보내 주세요." }, { status: 415 });
  }
  const author = await readGuestId();
  if (!author) return NextResponse.json({ error: "여행을 저장한 기기에서 올려 주세요." }, { status: 403 });

  const limited = rateLimit(`community-post:${clientIp(req)}`, POST_LIMIT);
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
  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "요청 형식 오류" }, { status: 400 });
  const checked = checkPost(parsed.data);
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });

  try {
    const id = await createSharedRoute({
      author,
      tripId: parsed.data.tripId,
      post: checked.value,
      photos: parsed.data.photos,
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return communityErrorResponse(error);
  }
}
