// [여행루트] 저장한 여행 갱신. 주최자·편집 가능 일행만(권한 판단은 0005 save_trip_snapshot 이 잠금 안에서 한다).
import { NextResponse } from "next/server";
import { z } from "zod";
import { readGuestId } from "@/modules/party/guestSession";
import { loadTrip, saveTrip } from "@/lib/tripStore";
import { roleForGuest } from "@/modules/trip/tripRows";
import { importableDays } from "@/modules/trip/importPlaces";
import { readSaveBody, storeErrorResponse } from "@/lib/tripApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const idSchema = z.string().uuid();

/**
 * 다른 여행으로 **장소를 가져오기** 위한 읽기(2026-11-13). 주최자·일행만.
 * 장소 목록만 준다 — 일행·메모·투표·게스트 ID 는 싣지 않는다(importPlaces 주석).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => NextResponse.json({ error: "여행을 찾을 수 없어요.", code: "not_found" }, { status: 404 });
  if (!idSchema.safeParse(id).success) return notFound();
  const guestId = await readGuestId();
  if (!guestId) return notFound();
  try {
    const result = await loadTrip(id);
    if (!result || !roleForGuest(result.loaded, guestId)) return notFound();
    return NextResponse.json({ id, title: result.trip.title, days: importableDays(result.trip) });
  } catch (error) {
    return storeErrorResponse(error);
  }
}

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
