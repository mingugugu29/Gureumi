// [커뮤니티] 라우트들이 같이 쓰는 오류 응답. DB 원래 메시지는 서버 로그에만. (2026-11-17)
import { NextResponse } from "next/server";
import { toCommunityError, type CommunityErrorCode } from "@/lib/communityDb";

const STATUS: Record<CommunityErrorCode, number> = {
  unconfigured: 503,
  not_found: 404,
  forbidden: 403,
  empty: 400,
  bad_route: 400,
  bad_photos: 400,
  too_many: 429,
  failed: 500,
};

const MESSAGE: Record<CommunityErrorCode, string> = {
  unconfigured: "커뮤니티 서버가 아직 준비 전이에요.",
  not_found: "찾을 수 없어요.",
  forbidden: "올릴 수 없어요.",
  empty: "장소를 한 곳 이상 담은 뒤 올려 주세요.",
  bad_route: "루트를 읽지 못했어요. 새로고침한 뒤 다시 해 주세요.",
  bad_photos: "사진을 다시 골라 주세요.",
  too_many: "오늘은 더 올릴 수 없어요. 내일 다시 올려 주세요.",
  failed: "잠시 뒤 다시 시도해 주세요.",
};

export function communityErrorResponse(error: unknown) {
  const e = toCommunityError(error);
  if (e.code === "failed" || e.code === "unconfigured") console.error("[community]", e.message);
  return NextResponse.json({ error: MESSAGE[e.code], code: e.code }, { status: STATUS[e.code] });
}

/** 다른 사이트에서 보낸 쓰기 요청을 막는 한 겹(lib/tripApi.ts readSaveBody 와 같은 이유). */
export function sameOriginOnly(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  try {
    if (new URL(origin).host === new URL(req.url).host) return null;
  } catch {
    /* 이상한 Origin */
  }
  return NextResponse.json({ error: "다른 사이트에서 보낸 요청이에요." }, { status: 403 });
}
