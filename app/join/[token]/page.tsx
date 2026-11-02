// [여행루트] 초대 링크 도착 화면 — 토큰을 검증해 "무슨 여행·무슨 권한"까지 보여준다. (V5-b)
//
// 여기서 끝나는 범위(오너와 합의, 2026-11-02):
//   ✅ 토큰 검증 · 여행 제목 · 받게 될 권한 · 폐기/만료/잘못된 링크 구분해서 거절
//   ⏭️ 닉네임 입력 · 실제 입장 · 일행 목록 → **V5-c**
//
// 왜 검증까지는 V5-b 에 들어와야 했나
//   폐기 버튼이 **정말 링크를 끊는지**를 확인할 방법이 없으면 그 기능은 만든 게 아니다.
//   끊은 링크를 눌러서 거절당하는 걸 봐야 끝난 것이다.
//
// 🔒 서버 컴포넌트다. 토큰은 **서버에서만** 해시·조회되고 브라우저로 내려가는 건
//    판정 결과(제목·권한·거절 이유)뿐이다. 토큰 원문을 클라이언트 props 로 넘기지 않는다.
import Link from "next/link";
import {
  hashInviteToken,
  inviteStatus,
  isInviteToken,
  joinDenialReason,
  type InviteStatus,
} from "@/modules/party/invite";
import { findInviteByHash } from "@/modules/party/inviteStore";
import { ROLE_DESCRIPTION, ROLE_LABEL } from "@/modules/party/permissions";
import { tripTitle } from "@/modules/party/tripAccess";
import AppHeader from "@/components/shell/AppHeader";
import PageShell from "@/components/shell/PageShell";
import type { TripRole } from "@/types";

export const metadata = {
  title: "초대 확인 — 여행 루트 플래너",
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

  const invite = findInviteByHash(await hashInviteToken(token));
  if (!invite) return miss;

  const status = inviteStatus(invite);
  if (status !== "active") return { status, trip: null, role: null };

  const title = tripTitle(invite.tripId);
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
          <section className="rounded-2xl border border-line bg-white p-6 text-center">
            <p className="text-3xl" aria-hidden>
              🔒
            </p>
            <h1 className="mt-3 text-lg font-bold text-ink">
              들어올 수 없는 링크예요
            </h1>
            <p className="mt-2 text-sm text-muted">{denial}</p>
          </section>
        ) : (
          <section className="rounded-2xl border border-line bg-white p-6">
            <p className="text-3xl" aria-hidden>
              ✈️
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

            {/* V5-c 에서 닉네임 입력칸과 실제 입장이 여기 들어온다.
                지금 눌리지 않는 버튼을 두는 이유: 받은 사람이 "다음에 뭘 하게 되는지"를
                알 수 있어야 하고, 오너가 링크를 테스트할 때 여기까지가 끝임을 알 수 있어야 한다. */}
            <button
              type="button"
              disabled
              title="V5-c에서 연결됩니다"
              className="mt-5 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm font-medium text-muted-soft"
            >
              참여하기 (다음 단계에서 연결)
            </button>
            <p className="mt-2 text-center text-xs text-muted-soft">
              링크는 살아 있어요. 닉네임 입력과 입장은 다음 단계에서 붙습니다.
            </p>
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
