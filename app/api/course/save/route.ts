// [저장/공유] 코스 저장 + 공유 slug 생성 + KPI 계측. (Step 6, AC-12)
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { serverClient } from "@/lib/supabase";
import { upsertPlaces } from "@/lib/placesCache";
import { logEvent } from "@/lib/analytics";
import type { Place } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const slotSchema = z.object({
  slotOrder: z.number().int().min(0).max(2),
  category: z.enum(["restaurant", "cafe", "activity"]),
  placeId: z.string().min(1),
  // 좌표: course_slots.place_id FK(=places) 보장을 위한 upsert 용 + 콜드캐시 geom.
  lat: z.number(),
  lng: z.number(),
  moodScore: z.number().nullable(),
  swapCount: z.number().int().min(0),
});

const bodySchema = z.object({
  anchor: z.object({ lat: z.number(), lng: z.number() }),
  radiusM: z.number().int().positive(),
  moodIds: z.array(z.string()).nonempty(),
  totalDistM: z.number().int().nullable(),
  slots: z.array(slotSchema).min(1),
});

/** 공유용 짧은 slug. */
function makeSlug(): string {
  return randomUUID().replace(/-/g, "").slice(0, 10);
}

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 JSON 본문" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "요청 형식 오류", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { anchor, radiusM, moodIds, totalDistM, slots } = parsed.data;

  let sb;
  try {
    sb = serverClient();
  } catch {
    return NextResponse.json(
      { error: "서버에 Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 },
    );
  }

  const now = new Date().toISOString();

  try {
    // course_slots.place_id 는 places(place_id) FK 이므로, 슬롯 장소를 먼저 보장한다.
    // (recommend 시 upsert 되지만 캐시 만료/직접 호출 등에 대비해 멱등 upsert.)
    const slotPlaces: Place[] = slots.map((s) => ({
      placeId: s.placeId,
      category: s.category,
      location: { lat: s.lat, lng: s.lng },
    }));
    await upsertPlaces(slotPlaces);

    // share_slug 는 UNIQUE. 희박한 충돌(23505) 시 새 slug 로 재시도.
    let course: { id: string } | null = null;
    let shareSlug = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      shareSlug = makeSlug();
      const { data, error } = await sb
        .from("courses")
        .insert({
          anchor_lat: anchor.lat,
          anchor_lng: anchor.lng,
          radius_m: radiusM,
          mood_ids: moodIds,
          share_slug: shareSlug,
          total_dist_m: totalDistM,
          saved_at: now,
        })
        .select("id")
        .single();
      if (!error && data) {
        course = data;
        break;
      }
      // 23505 = unique_violation → slug 충돌, 재시도. 그 외 에러는 즉시 중단.
      if (error?.code !== "23505") {
        throw new Error(error?.message ?? "코스 저장 실패");
      }
    }
    if (!course) {
      throw new Error("공유 slug 생성에 반복 실패했습니다. 다시 시도해주세요.");
    }

    const slotRows = slots.map((s) => ({
      course_id: course.id,
      slot_order: s.slotOrder,
      category: s.category,
      place_id: s.placeId,
      mood_score: s.moodScore,
      swap_count: s.swapCount,
    }));
    const { error: slotErr } = await sb.from("course_slots").insert(slotRows);
    if (slotErr) throw new Error(slotErr.message);

    await logEvent("course_saved", course.id, {
      moodIds,
      radiusM,
      maxSwap: Math.max(0, ...slots.map((s) => s.swapCount)),
    });

    return NextResponse.json({ id: course.id, shareSlug });
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
