// [여행루트] 이 여행에서 나가기. (V5-c)
//
// 경로가 `/members/me` 인 이유: 지울 대상을 **주소로 받지 않는다.** `/members/[id]` 로
//   두면 남의 멤버 id 를 넣어 내보낼 수 있는 모양이 되고, 그걸 막는 검사를 또 적어야 한다.
//   "나"는 쿠키가 정하므로 주소에 적을 게 없다. (남을 내보내는 기능은 V6 의 member:manage)
//
// 왜 V5-c 에 들어왔나 — 없으면 **되돌릴 수 없는 상태**가 생긴다
//   오너가 자기 여행의 보기 전용 링크를 눌러 확인해 보면, 그 브라우저는 그 뒤로 계속
//   보기 전용이다. 쿠키를 지우는 길이 앱 안에 없으면 개발자도구를 열어야 한다 —
//   "기능은 앱 화면 안에 있어야 한다"(체크포인트 §5)에 걸린다.
import { NextResponse } from "next/server";
import { findMember, removeMember, setMemberGurumi, tripKind } from "@/modules/party/partyRepo";
import { formatGurumiStyle, parseGurumiStyle } from "@/modules/companion/gurumiStyle";
import { z } from "zod";
import { storeErrorResponse } from "@/lib/tripApi";
import { resolveTripViewer } from "@/modules/party/tripAccess";
import { clearGuestCookie } from "@/modules/party/guestSession";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ tripId: string }> },
) {
  const { tripId } = await params;
  try {
    return await leave(tripId);
  } catch (error) {
    return storeErrorResponse(error);
  }
}

async function leave(tripId: string) {
  const viewer = await resolveTripViewer(tripId);
  if (!viewer) {
    return NextResponse.json({ error: "여행을 찾을 수 없어요" }, { status: 404 });
  }

  // 주최자는 나갈 수 없다 — 주인 없는 여행이 남는다. 403 으로 **이유를 말해 준다**
  //   (저장소도 같은 걸 막지만, 저장소는 null 만 돌려줘서 이유를 전할 수 없다).
  if (viewer.role === "owner") {
    return NextResponse.json(
      { error: "주최자는 여행에서 나갈 수 없어요. 여행을 삭제해야 해요" },
      { status: 403 },
    );
  }

  // 일행 기록이 없는데도 쿠키가 남아 있는 경우(저장소 초기화·다른 여행의 쿠키)에는
  //   지울 행이 없다. 그래도 **쿠키는 비워 준다** — 사람이 하려던 일은 "이 신원에서
  //   벗어나기"이고, 404 를 주면 영문 모른 채 같은 상태에 갇힌다.
  const existed = Boolean(await findMember(tripId, viewer.actor));
  if (existed) await removeMember(tripId, viewer.actor);

  // 저장한 여행에서는 **쿠키를 지우지 않는다.** 쿠키는 이 브라우저의 신원 전체라서,
  //   지우면 내가 만든 다른 여행(주최자 자리)까지 잃는다. 이 여행의 일행 기록만 지운다.
  //   (목업에서 쿠키를 지우는 건 "보기 전용으로 갇힌 브라우저"를 풀어 주는 탈출구였다.)
  if (tripKind(tripId) === "saved") {
    return NextResponse.json({ left: existed, path: "/trips" });
  }
  return clearGuestCookie(
    NextResponse.json({ left: existed, path: "/" }),
  );
}

// ── 내 구르미 바꾸기 (2026-11-13) ──────────────────────────────────
// 일행이면 권한과 상관없이 바꿀 수 있다(보기 전용도) — 내 캐릭터일 뿐 일정을 바꾸지 않는다.
// 바꿀 대상은 주소가 아니라 쿠키가 정한다(위 DELETE 와 같은 이유). 값은 정해진 모양·색 목록 안에서만.
const gurumiSchema = z.object({ gurumi: z.string().max(40) });

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ tripId: string }> },
) {
  const { tripId } = await params;
  try {
    const viewer = await resolveTripViewer(tripId);
    if (!viewer) {
      return NextResponse.json({ error: "여행을 찾을 수 없어요" }, { status: 404 });
    }
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return NextResponse.json({ error: "JSON 형식 오류" }, { status: 400 });
    }
    const parsed = gurumiSchema.safeParse(raw);
    const style = parsed.success ? parseGurumiStyle(parsed.data.gurumi) : null;
    if (!style) {
      return NextResponse.json({ error: "고를 수 없는 구르미예요" }, { status: 400 });
    }
    const member = await setMemberGurumi(tripId, viewer.actor, formatGurumiStyle(style));
    if (!member) {
      return NextResponse.json({ error: "일행으로 참여한 뒤에 고를 수 있어요" }, { status: 404 });
    }
    return NextResponse.json({ gurumi: member.gurumi });
  } catch (error) {
    return storeErrorResponse(error);
  }
}
