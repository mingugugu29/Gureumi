// [설정] 키 상태 조회 / 저장 / 삭제. 개발 환경 전용. (S1)
//
// 🔒 비밀키(GOOGLE_PLACES_API_KEY, KMA_AUTH_KEY)의 원문은 **절대 응답에 담지 않는다.**
//    GET 은 마스킹된 미리보기와 출처(store/env)만 돌려준다.
import { NextResponse } from "next/server";
import { z } from "zod";
import { KEY_SPECS, type KeyId } from "@/modules/settings/keySpec";
import {
  isSettingsEnabled,
  keyStatuses,
  writeStore,
} from "@/modules/settings/keyStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 배포환경에서는 라우트가 없는 것처럼 보이게 한다(존재 자체를 숨김). */
function guard(): NextResponse | null {
  if (isSettingsEnabled()) return null;
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

const idEnum = z.enum(
  KEY_SPECS.map((s) => s.id) as [KeyId, ...KeyId[]],
);

const saveSchema = z.object({
  // 넘긴 항목만 반영한다. 빈 문자열은 "삭제" 의미.
  values: z.record(idEnum, z.string().max(500)),
});

export async function GET() {
  const blocked = guard();
  if (blocked) return blocked;
  return NextResponse.json({ statuses: keyStatuses() });
}

export async function POST(req: Request) {
  const blocked = guard();
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON 형식 오류" }, { status: 400 });
  }

  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "요청 형식 오류", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    writeStore(parsed.data.values);
  } catch (err) {
    return NextResponse.json(
      { error: `저장 실패: ${(err as Error).message}` },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, statuses: keyStatuses() });
}
