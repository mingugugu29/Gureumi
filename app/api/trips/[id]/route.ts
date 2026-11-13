// [여행루트] 저장한 여행 갱신. 주최자·편집 가능 일행만(권한 판단은 0005 save_trip_snapshot 이 잠금 안에서 한다).
import { NextResponse } from "next/server";
import { z } from "zod";
import { readGuestId } from "@/modules/party/guestSession";
import { saveTrip } from "@/lib/tripStore";
import { readSaveBody, storeErrorResponse } from "@/lib/tripApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const idSchema = z.string().uuid();

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: "여행을 찾을 수 없어요.", code: "not_found" }, { status: 404 });
  }
  const guestId = await readGuestId();
  if (!guestId) {
    return NextResponse.json({ error: "이 여행을 저장할 권한이 없어요.", code: "forbidden" }, { status: 403 });
  }
  const read = await readSaveBody(req);
  if (read.error) return read.error;
  if (!read.body.expectedUpdatedAt && !read.body.force) {
    return NextResponse.json({ error: "요청 형식 오류" }, { status: 400 });
  }
  try {
    const result = await saveTrip({
      tripId: id,
      guestId,
      expectedUpdatedAt: read.body.expectedUpdatedAt ?? null,
      force: read.body.force ?? false,
      payload: read.body.trip,
    });
    return NextResponse.json(result);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
