// [여행루트] 초대 링크 목록 조회 / 발급. (V5-b)
//
// 🔒 이 라우트가 지키는 것
//   ① 권한은 **서버에서도** 본다. 화면에서 버튼을 숨기는 것과 같은 규칙(can())으로,
//      같은 판정 함수를 통과시킨다 — 규칙을 두 번 적지 않는다(permissions.ts 주석).
//   ② 토큰 원문은 **발급 응답에만** 실린다. 저장소에는 해시만 들어가고,
//      GET 으로 다시 꺼낼 길은 없다(목록의 token 은 언제나 null).
//   ③ 링크 주소는 서버가 조립하지 않는다 — token 만 주고 브라우저가 자기 origin 으로 만든다.
//      프록시 뒤에서 Host 헤더를 믿고 주소를 박으면 엉뚱한 도메인이 링크에 섞인다.
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { can } from "@/modules/party/permissions";
import { resolveTripRole } from "@/modules/party/tripAccess";
import {
  createInviteToken,
  expiresAtFrom,
  hashInviteToken,
  normalizeInviteLabel,
} from "@/modules/party/invite";
import { insertInvite, listInvites } from "@/modules/party/partyRepo";
import { storeErrorResponse } from "@/lib/tripApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 발급은 쓰기다 — 목록 조회보다 촘촘히 막는다. */
const ISSUE_LIMIT = { limit: 20, windowMs: 60_000 };

const issueSchema = z.object({
  // owner 는 받지 않는다 — 스키마 0004 의 trip_invites_role_valid 제약과 같은 범위다.
  role: z.enum(["editor", "viewer"]),
  label: z.string().max(200).optional(),
  // null = 무기한. undefined 로 생략하면 30일로 본다(화면 기본값과 같다).
  expiresInDays: z.union([z.literal(7), z.literal(30), z.null()]).optional(),
});

/**
 * 권한 확인. 통과하면 null, 막히면 그대로 돌려줄 응답.
 *
 * 404 와 403 을 구분하는 이유: 모르는 여행에 404 를 주면 "그 여행이 있는지"를
 *   알려 주지 않는다. 내 여행인데 권한이 모자란 경우만 403 으로 이유를 말한다.
 */
async function requireInviteManager(
  tripId: string,
): Promise<NextResponse | null> {
  // V5-c 부터 이 판정이 **게스트 쿠키를 본다**(tripAccess 주석). 보기 전용·편집 권한으로
  //   참여한 사람은 여기서 403 으로 막힌다 — 일행이 또 다른 일행을 부를 수 없다.
  const role = await resolveTripRole(tripId);
  if (!role) {
    return NextResponse.json({ error: "여행을 찾을 수 없어요" }, { status: 404 });
  }
  if (!can(role, "invite:manage")) {
    return NextResponse.json(
      { error: "초대 링크는 주최자만 관리할 수 있어요" },
      { status: 403 },
    );
  }
  return null;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tripId: string }> },
) {
  const { tripId } = await params;
  try {
    const blocked = await requireInviteManager(tripId);
    if (blocked) return blocked;
    return NextResponse.json({ invites: await listInvites(tripId) });
  } catch (error) {
    return storeErrorResponse(error);
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ tripId: string }> },
) {
  const { tripId } = await params;
  try {
    return await issue(req, tripId);
  } catch (error) {
    return storeErrorResponse(error);
  }
}

async function issue(req: Request, tripId: string) {
  const blocked = await requireInviteManager(tripId);
  if (blocked) return blocked;

  const limited = rateLimit(`invite:${clientIp(req)}`, ISSUE_LIMIT);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "초대 링크를 너무 자주 만들고 있어요. 잠시 후 다시 시도해 주세요" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON 형식 오류" }, { status: 400 });
  }

  const parsed = issueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "요청 형식 오류", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const token = createInviteToken();
  const invite = await insertInvite({
    tripId,
    tokenHash: await hashInviteToken(token),
    role: parsed.data.role,
    label: normalizeInviteLabel(parsed.data.label ?? ""),
    expiresAt: expiresAtFrom(
      parsed.data.expiresInDays === undefined ? 30 : parsed.data.expiresInDays,
    ),
  });

  // token 은 여기서 딱 한 번 나간다. 다시 물어볼 수 없다는 걸 화면이 알고 있어야 한다.
  return NextResponse.json({ invite: { ...invite, token } }, { status: 201 });
}
