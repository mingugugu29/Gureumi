// [여행루트] /api/trips 라우트들이 같이 쓰는 요청 읽기·오류 응답. (서버 전용)
import { NextResponse } from "next/server";
import { z } from "zod";
import { savePayloadSchema } from "@/modules/trip/tripRows";
import { TripStoreError } from "./tripStore";

/** 여행 한 벌(30일 × 50곳)도 이 안에 넉넉히 들어간다. 그보다 크면 이상한 요청이다. */
const BODY_MAX_BYTES = 512 * 1024;

export const saveBodySchema = z.object({
  trip: savePayloadSchema,
  /** 갱신일 때: 내가 불러온 시점의 updatedAt. 그새 누가 저장했으면 409. */
  expectedUpdatedAt: z.string().datetime({ offset: true }).nullable().optional(),
  /** "그래도 저장" — 남의 변경을 덮어쓴다는 걸 사용자가 알고 눌렀을 때만. */
  force: z.boolean().optional(),
});

/**
 * JSON 본문을 읽는다. Content-Type 을 확인하는 이유: 다른 사이트의 평범한 form 전송은
 *   application/json 을 보낼 수 없다(보내려면 CORS 사전 요청이 필요하고 우리는 허락하지 않는다).
 *   쿠키가 SameSite=Lax 라도 한 겹 더 막아 둔다.
 */
export async function readSaveBody(req: Request) {
  if (!req.headers.get("content-type")?.includes("application/json")) {
    return { error: NextResponse.json({ error: "JSON 으로 보내 주세요." }, { status: 415 }) };
  }
  const text = await req.text();
  if (text.length > BODY_MAX_BYTES) {
    return { error: NextResponse.json({ error: "여행이 너무 커서 저장할 수 없어요." }, { status: 413 }) };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: NextResponse.json({ error: "잘못된 JSON 본문" }, { status: 400 }) };
  }
  const parsed = saveBodySchema.safeParse(json);
  if (!parsed.success) {
    return { error: NextResponse.json({ error: "요청 형식 오류", issues: parsed.error.flatten() }, { status: 400 }) };
  }
  return { body: parsed.data };
}

const STATUS: Record<TripStoreError["code"], number> = {
  unconfigured: 503,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  failed: 500,
};

const MESSAGE: Record<TripStoreError["code"], string> = {
  unconfigured: "저장소(Supabase)가 아직 연결되지 않았어요.",
  forbidden: "이 여행을 저장할 권한이 없어요.",
  not_found: "여행을 찾을 수 없어요.",
  conflict: "다른 곳에서 이 여행을 먼저 저장했어요.",
  failed: "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.",
};

/** 저장소 오류 → 응답. DB 의 원래 메시지는 서버 로그에만 남기고 화면에 보내지 않는다. */
export function storeErrorResponse(error: unknown) {
  const code = error instanceof TripStoreError ? error.code : "failed";
  if (code === "failed") console.error("[trips]", error);
  return NextResponse.json({ error: MESSAGE[code], code }, { status: STATUS[code] });
}
