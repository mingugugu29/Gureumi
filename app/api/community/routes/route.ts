// [커뮤니티] 올린 루트 목록 / 올리기. (2026-11-17)
//
// 🔒 지키는 것
//   ① 2026-11-17 오너: 저장 없이 **화면의 루트를 바로** 올린다. 글은 여행과 떨어진 스냅샷이고 쓴 사람(기기)의 것이다.
//      장소는 0005 저장과 같은 규칙으로만 DB 에 들어간다 — place_id 영구, 표시 정보는 places_cache 30일(처음 한 번만).
//      가짜 장소(mock_·sample_)는 거부한다.
//   ② 사진은 "내가 올렸고 아직 안 붙은" 것만 붙는다(SQL 함수가 잠그고 확인).
//   ③ 목록은 누구나 본다. 작성자 id 는 내보내지 않는다 — "내 글인가"만.
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { createSharedRoute, listSharedRoutes } from "@/lib/communityDb";
import { BODY_MAX, checkPost, isPhotoPath, PHOTOS_MAX, REGION_MAX, THEMES_MAX, TITLE_MAX } from "@/modules/community/post";
import { ensureGuest, readGuestId, setGuestCookie } from "@/modules/party/guestSession";
import { CATEGORIES, displaySchema, STOPS_PER_DAY_MAX } from "@/modules/trip/tripRows";
import { MAX_TRIP_DAYS } from "@/modules/trip/schedule";
import { communityErrorResponse, sameOriginOnly } from "../errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const POST_LIMIT = { limit: 5, windowMs: 60_000 };
const LIST_LIMIT = 30;

// 정리 전 길이는 넉넉히(공백 정리로 줄어든다) — 진짜 상한은 checkPost 가 본다
const stopSchema = z.object({
  placeId: z
    .string()
    .min(1)
    .max(300)
    .refine((id) => !/^(mock_|sample_)/.test(id)),
  category: z.enum(CATEGORIES),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  display: displaySchema.nullable(),
});

const postSchema = z.object({
  days: z.array(z.array(stopSchema).max(STOPS_PER_DAY_MAX)).min(1).max(MAX_TRIP_DAYS),
  title: z.string().max(TITLE_MAX * 4),
  region: z.string().max(REGION_MAX * 4),
  themes: z.array(z.string().max(20)).max(THEMES_MAX * 2),
  body: z.string().max(BODY_MAX * 2),
  authorName: z.string().max(100),
  photos: z.array(z.string().refine(isPhotoPath)).max(PHOTOS_MAX),
});

export async function GET(req: Request) {
  try {
    const viewer = await readGuestId();
    // ?mine=1 — 마이페이지 "내가 올린 글"
    const onlyMine = new URL(req.url).searchParams.get("mine") === "1";
    const routes = await listSharedRoutes(viewer, LIST_LIMIT, onlyMine);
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
  // 신원이 없으면 지금 만든다 — 저장 없이 올리므로 처음 올리는 사람은 쿠키가 없을 수 있다
  const guest = await ensureGuest();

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
  if (!parsed.data.days.some((d) => d.length > 0)) {
    return NextResponse.json({ error: "장소를 한 곳 이상 담은 뒤 올려 주세요." }, { status: 400 });
  }

  try {
    const id = await createSharedRoute({
      author: guest.id,
      post: checked.value,
      days: parsed.data.days,
      photos: parsed.data.photos,
    });
    const res = NextResponse.json({ id }, { status: 201 });
    return guest.fresh ? setGuestCookie(res, guest.secret) : res;
  } catch (error) {
    return communityErrorResponse(error);
  }
}
