// [여행루트] 초대 링크로 참여하기 — 닉네임을 받아 일행으로 등록한다. (V5-c)
//
// 🔒 이 라우트가 지키는 것
//   ① **게스트 ID 는 서버가 발급한다.** 브라우저가 보내온 ID 는 받지도 않는다 —
//      요청 body 에 guestId 가 들어올 자리가 아예 없다(기획서 §7-1 ①번 전제).
//      이미 쿠키를 들고 있으면 그 신원을 이어 쓴다.
//   ② **권한은 링크가 정한다.** body 의 role 같은 건 보지 않는다. 받는 사람이 자기 권한을
//      말할 수 있으면 그건 권한이 아니다. 링크에 실린 role 이 유일한 근거다.
//   ③ **토큰은 응답에 실리지 않는다.** 들어온 토큰을 해시해 조회만 하고, 돌려주는 건
//      어디로 갈지(path)와 내 신원뿐이다.
//   ④ **닉네임은 실패시키지 않는다.** 빈 이름이든 긴 이름이든 checkNickname 이 쓸 값을
//      만들어 준다 — 문 앞에서 돌려보내지 않는다(identity.ts 주석).
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import {
  hashInviteToken,
  inviteStatus,
  isInviteToken,
  joinDenialReason,
} from "@/modules/party/invite";
import { checkNickname } from "@/modules/party/identity";
import { findInviteByHash, findTripTitle, joinTrip, tripPath } from "@/modules/party/partyRepo";
import { ensureGuest, setGuestCookie } from "@/modules/party/guestSession";
import { TripStoreError } from "@/lib/tripStore";
import { storeErrorResponse } from "@/lib/tripApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 참여는 쓰기다 — 발급(20/분)보다 조금 넉넉하게 둔다. 링크 하나를 단톡방에 뿌리면
 * 여러 명이 거의 동시에 들어오는데, 그걸 공격으로 보면 안 된다.
 */
const JOIN_LIMIT = { limit: 30, windowMs: 60_000 };

const joinSchema = z.object({
  token: z.string().max(200),
  // 길이·공백 정리는 checkNickname 이 한다. 여기서는 터무니없이 긴 본문만 막는다.
  nickname: z.string().max(200).optional(),
});

export async function POST(req: Request) {
  const limited = rateLimit(`join:${clientIp(req)}`, JOIN_LIMIT);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "참여 시도가 너무 잦아요. 잠시 후 다시 시도해 주세요" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON 형식 오류" }, { status: 400 });
  }

  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "요청 형식 오류", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { token } = parsed.data;

  // 도착 화면(/join/[token])과 **같은 순서**로 판정한다 — 화면에서는 들어올 수 있다고
  //   해 놓고 여기서 다른 이유로 막으면 사람이 영문을 모른다.
  //   모양 검사를 해시보다 먼저 하는 이유는 invite.ts 의 isInviteToken 주석에 있다.
  if (!isInviteToken(token)) {
    return NextResponse.json(
      { error: joinDenialReason("unknown") },
      { status: 404 },
    );
  }

  try {
    return await join(token, parsed.data.nickname);
  } catch (error) {
    // 확인과 참여 사이에 폐기된 링크(DB 함수가 'gone' 으로 막음)는 410 으로 같은 말을 한다
    if (error instanceof TripStoreError && error.message === "gone") {
      return NextResponse.json({ error: joinDenialReason("revoked") }, { status: 410 });
    }
    if (error instanceof TripStoreError) return storeErrorResponse(error);
    throw error;
  }
}

async function join(token: string, rawNickname: string | undefined) {
  const tokenHash = await hashInviteToken(token);
  const invite = await findInviteByHash(tokenHash);
  if (!invite) {
    return NextResponse.json(
      { error: joinDenialReason("unknown") },
      { status: 404 },
    );
  }

  const status = inviteStatus(invite);
  if (status !== "active") {
    // 410 Gone: 있었지만 더는 쓸 수 없는 것. 404(없음)와 구분해 둔다.
    return NextResponse.json(
      { error: joinDenialReason(status) },
      { status: 410 },
    );
  }

  if (!(await findTripTitle(invite.tripId))) {
    // 저장소가 비면(dev 재시작) 링크는 남아도 여행을 모를 수 있다
    return NextResponse.json(
      { error: joinDenialReason("unknown") },
      { status: 404 },
    );
  }

  // 쿠키를 들고 있으면 **그 신원을 이어 쓴다.** 새로 발급하면 같은 사람이 링크를 두 번
  //   누를 때마다 일행 목록에 새 사람이 쌓이고, 먼저 담아 둔 장소·투표가 남의 것이 된다.
  //   쿠키에는 비밀 값, DB·권한에는 그 공개 ID(guestSession 주석)
  const guest = await ensureGuest();
  const guestId = guest.id;

  const nickname = checkNickname(rawNickname ?? "");
  const member = await joinTrip({ invite, tokenHash, guestId, displayName: nickname.value });

  // 신원은 **응답 쿠키로만** 나간다. body 에 guestId 를 담지 않는 이유:
  //   화면이 그 값을 알아야 할 일이 없고, 알게 되면 다음 요청에 실어 보내고 싶어진다.
  return setGuestCookie(
    NextResponse.json({
      tripId: invite.tripId,
      path: tripPath(invite.tripId),
      role: member.role,
      displayName: member.displayName,
      // 이름을 고쳐서 저장했으면 화면이 그 사실을 말해 줄 수 있어야 한다
      nicknameProblem: nickname.problem,
    }),
    guest.secret,
  );
}
