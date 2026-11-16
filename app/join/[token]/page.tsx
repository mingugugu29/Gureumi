// [여행루트] 초대 링크 도착 화면 — 토큰을 검증해 "무슨 여행·무슨 권한"까지 보여준다. (V5-b)
//
// 범위:
//   ✅ 토큰 검증 · 여행 제목 · 받게 될 권한 · 폐기/만료/잘못된 링크 구분해서 거절 (V5-b)
//   ✅ 닉네임 입력 · 실제 입장 → JoinForm + POST /api/join (V5-c)
//
// 왜 화면과 서버가 **같은 순서로 두 번** 판정하나
//   이 화면의 판정은 "버튼을 보여줄까"를 정하는 것뿐이다. 실제로 들어오는 건
//   POST /api/join 이고, 그쪽이 토큰을 다시 해시해 다시 본다 — 화면을 거치지 않고
//   API 를 직접 부르는 길이 늘 있기 때문이다(permissions.ts 의 "같은 규칙" 원칙).
//   순서를 똑같이 맞춰 둔 이유: 화면은 들어올 수 있다고 했는데 서버가 다른 이유로
//   막으면 받은 사람이 영문을 모른다.
//
// 🔒 서버 컴포넌트다. 토큰은 **서버에서만** 해시·조회되고 브라우저로 내려가는 건
//    판정 결과(제목·권한·거절 이유)뿐이다. 토큰 원문을 클라이언트 props 로 넘기지 않는다.
import { Lock, Plane } from "lucide-react";
import Link from "next/link";
import {
  hashInviteToken,
  inviteStatus,
  isInviteToken,
  joinDenialReason,
  type InviteStatus,
} from "@/modules/party/invite";
import { ROLE_DESCRIPTION, ROLE_LABEL } from "@/modules/party/permissions";
import { findInviteByHash, findTripTitle } from "@/modules/party/partyRepo";
import JoinForm from "@/components/party/JoinForm";
import AppHeader from "@/components/shell/AppHeader";
import PageShell from "@/components/shell/PageShell";
import type { TripRole } from "@/types";

export const metadata = {
  title: "초대 확인",
};

/** 링크를 눌렀을 때 서버가 내린 판정. 화면은 이 값만 본다. */
interface JoinVerdict {
  status: InviteStatus | "unknown";
  /** 쓸 수 있는 링크일 때만 채워진다. */
  trip: { title: string } | null;
  role: Exclude<TripRole, "owner"> | null;
}

/**
 * 토큰 하나를 판정한다.
 *
 * 모양 검사를 **해시보다 먼저** 하는 이유는 invite.ts 의 isInviteToken 주석에 적어 뒀다.
 * 모르는 여행(목업에 없는 tripId)으로 발급된 링크도 unknown 으로 떨어뜨린다 —
 *   dev 서버를 재시작해 저장소가 비면 그런 상태가 될 수 있다.
 */
async function verify(token: string): Promise<JoinVerdict> {
  const miss: JoinVerdict = { status: "unknown", trip: null, role: null };
  if (!isInviteToken(token)) return miss;

  // 저장소 오류(연결 끊김 등)는 "없는 링크"로 보여준다 — 도착 화면이 500 으로 깨지면
  //   받은 사람은 링크를 의심할 길도 없다. 참여 버튼(POST /api/join)이 진짜 이유를 다시 말한다.
  let invite: Awaited<ReturnType<typeof findInviteByHash>>;
  let title: string | null;
  try {
    invite = await findInviteByHash(await hashInviteToken(token));
    if (!invite) return miss;
    title = inviteStatus(invite) === "active" ? await findTripTitle(invite.tripId) : null;
  } catch {
    return miss;
  }

  const status = inviteStatus(invite);
  if (status !== "active") return { status, trip: null, role: null };

  if (!title) return miss;

  return { status, trip: { title }, role: invite.role };
}

export default async function JoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const verdict = await verify(token);
  const denial = joinDenialReason(verdict.status);

  return (
    <PageShell header={<AppHeader title="초대 확인" />}>
      <div className="mx-auto w-full max-w-md px-4 pb-24 pt-6 pb-safe lg:py-12">
        {denial ? (
          <section className="rounded-2xl border border-line bg-surface p-6 text-center">
            <p className="text-3xl" aria-hidden>
              <Lock aria-hidden size={28} strokeWidth={1.5} className="mx-auto" />
            </p>
            <h1 className="mt-3 text-lg font-bold text-ink">
              들어올 수 없는 링크예요
            </h1>
            <p className="mt-2 text-sm text-muted">{denial}</p>
          </section>
        ) : (
          <section className="rounded-2xl border border-line bg-surface p-6">
            <p className="text-3xl" aria-hidden>
              <Plane aria-hidden size={28} strokeWidth={1.5} className="text-ink" />
            </p>
            <h1 className="mt-3 text-xl font-bold tracking-tightish text-ink">
              {verdict.trip?.title}
            </h1>
            <p className="mt-1 text-sm text-muted">
              여행에 함께 짜자고 초대받았어요
            </p>

            {verdict.role && (
              <div className="mt-5 rounded-xl bg-paper-soft px-4 py-3">
                <p className="text-sm font-semibold text-ink">
                  {ROLE_LABEL[verdict.role]} 권한으로 참여해요
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {ROLE_DESCRIPTION[verdict.role]}
                </p>
              </div>
            )}

            {/* 토큰을 **클라이언트로 내려보내는 유일한 자리**다.
                이미 이 사람의 주소창에 들어 있는 값이라 새로 노출되는 건 없고,
                참여 요청에 실어 보내려면 폼이 알아야 한다(서버가 다시 검증한다). */}
            <JoinForm token={token} roleLabel={ROLE_LABEL[verdict.role ?? "editor"]} />
          </section>
        )}

        <p className="mt-6 text-center text-xs text-muted-soft">
          <Link href="/trip/demo" className="underline hover:text-muted">
            샘플 여행 둘러보기
          </Link>
        </p>
      </div>
    </PageShell>
  );
}
