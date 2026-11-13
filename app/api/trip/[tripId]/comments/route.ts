// [여행루트] 일행 코멘트 — 목록 / 쓰기. (2026-11-13)
//
// 🔒 지키는 것
//   ① 읽기·쓰기 모두 **일행만**. 주최자도 일행도 아니면 404(여행이 있는지도 말하지 않는다).
//   ② 작성자는 쿠키로 판정한 신원뿐이다. 본문에 작성자 자리가 없다.
//   ③ 응답에 다른 사람의 게스트 ID 를 싣지 않는다 — 이름과 "내 글인가"만 준다.
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { storeErrorResponse } from "@/lib/tripApi";
import { COMMENTS_LIMIT, normalizeCommentBody, toCommentViews } from "@/modules/party/comments";
import { can, denialReason } from "@/modules/party/permissions";
import { insertComment, listComments, listMembers } from "@/modules/party/partyRepo";
import { resolveTripViewer } from "@/modules/party/tripAccess";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 쓰기는 사람 손 속도면 충분하다. 도배만 막는다. */
const WRITE_LIMIT = { limit: 20, windowMs: 60_000 };

const writeSchema = z.object({ body: z.string().max(2000) });

const NOT_FOUND = () => NextResponse.json({ error: "여행을 찾을 수 없어요" }, { status: 404 });

export async function GET(_req: Request, { params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  try {
    const viewer = await resolveTripViewer(tripId);
    if (!viewer) return NOT_FOUND();
    const [comments, members] = await Promise.all([listComments(tripId, COMMENTS_LIMIT), listMembers(tripId)]);
    return NextResponse.json({
      comments: toCommentViews(comments, members, viewer.actor, viewer.role),
      canWrite: can(viewer.role, "comment:write"),
    });
  } catch (error) {
    return storeErrorResponse(error);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  try {
    const viewer = await resolveTripViewer(tripId);
    if (!viewer) return NOT_FOUND();
    if (!can(viewer.role, "comment:write")) {
      return NextResponse.json({ error: denialReason(viewer.role, "comment:write") }, { status: 403 });
    }

    const limited = rateLimit(`comment:${clientIp(req)}`, WRITE_LIMIT);
    if (!limited.ok) {
      return NextResponse.json(
        { error: "코멘트를 너무 빨리 남기고 있어요. 잠시 후 다시 시도해 주세요" },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
      );
    }

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return NextResponse.json({ error: "JSON 형식 오류" }, { status: 400 });
    }
    const parsed = writeSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "요청 형식 오류" }, { status: 400 });
    const body = normalizeCommentBody(parsed.data.body);
    if ("error" in body) return NextResponse.json({ error: body.error }, { status: 400 });

    const comment = await insertComment({ tripId, author: viewer.actor, body: body.value });
    const [view] = toCommentViews([comment], [], viewer.actor, viewer.role);
    return NextResponse.json({ comment: view }, { status: 201 });
  } catch (error) {
    return storeErrorResponse(error);
  }
}
