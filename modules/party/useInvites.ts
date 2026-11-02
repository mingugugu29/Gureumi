"use client";

// [여행루트] 초대 링크 목록·발급·폐기·재발급을 다루는 훅. (V5-b)
//
// 화면(InviteSheet)에서 fetch 를 떼어낸 이유:
//   발급 1회 노출·재발급 두 번 호출 같은 **순서 규칙**이 JSX 사이에 흩어지면
//   버튼을 하나 옮길 때 같이 깨진다. 규칙은 여기, 그리는 건 저기.
import { useCallback, useEffect, useState } from "react";
import type { TripInvite, TripRole } from "@/types";
import { originalExpiryDays, type ExpiryDays } from "./invite";

export type InvitableRole = Exclude<TripRole, "owner">;

export interface IssueOptions {
  role: InvitableRole;
  label: string;
  expiresInDays: ExpiryDays;
}

export interface UseInvitesResult {
  invites: TripInvite[];
  loading: boolean;
  /** 지금 쓰기 작업이 돌고 있는지 — 버튼을 겹쳐 누르지 못하게 한다. */
  busy: boolean;
  /** 사람이 읽을 수 있는 실패 사유. 없으면 null. */
  problem: string | null;
  /**
   * 방금 발급된 링크의 **원문 토큰**. 서버가 다시 알려주지 않으므로 이 값이 사라지면 끝이다.
   * 그래서 목록 새로고침으로는 지워지지 않고, 오너가 닫을 때만 비운다.
   */
  freshToken: { inviteId: string; token: string } | null;
  issue: (options: IssueOptions) => Promise<void>;
  revoke: (inviteId: string) => Promise<void>;
  /** 끊고 같은 조건으로 다시 발급. 순서(폐기→발급) 이유는 라우트 주석에 있다. */
  reissue: (invite: TripInvite) => Promise<void>;
  dismissFreshToken: () => void;
}

/** 서버 응답에서 사람에게 보여줄 한 줄을 뽑는다. */
async function errorFrom(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string };
    if (json.error) return json.error;
  } catch {
    // 본문이 JSON 이 아닐 수 있다(502 등) — 아래 기본 문구로 떨어진다
  }
  return `요청이 실패했어요 (${res.status})`;
}

export function useInvites(tripId: string): UseInvitesResult {
  const [invites, setInvites] = useState<TripInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [freshToken, setFreshToken] =
    useState<UseInvitesResult["freshToken"]>(null);

  const base = `/api/trip/${encodeURIComponent(tripId)}/invites`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(base);
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = (await res.json()) as { invites: TripInvite[] };
      setInvites(json.invites);
      setProblem(null);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "목록을 불러오지 못했어요");
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  /** 발급 한 번. 돌려주는 값은 **원문 토큰** — 부르는 쪽이 재발급에서 다시 쓴다. */
  const postIssue = useCallback(
    async (options: IssueOptions) => {
      const res = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: options.role,
          label: options.label,
          expiresInDays: options.expiresInDays,
        }),
      });
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = (await res.json()) as { invite: TripInvite };
      if (!json.invite.token) {
        // 토큰 없이 성공하면 복사할 게 없다 — 조용히 넘기면 오너가 빈 링크를 붙여 보낸다
        throw new Error("링크는 만들어졌지만 주소를 받지 못했어요. 목록에서 재발급해 주세요");
      }
      return { inviteId: json.invite.id, token: json.invite.token };
    },
    [base],
  );

  const issue = useCallback(
    async (options: IssueOptions) => {
      setBusy(true);
      setProblem(null);
      try {
        setFreshToken(await postIssue(options));
        await load();
      } catch (e) {
        setProblem(e instanceof Error ? e.message : "링크를 만들지 못했어요");
      } finally {
        setBusy(false);
      }
    },
    [postIssue, load],
  );

  const deleteInvite = useCallback(
    async (inviteId: string) => {
      const res = await fetch(`${base}/${encodeURIComponent(inviteId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(await errorFrom(res));
    },
    [base],
  );

  const revoke = useCallback(
    async (inviteId: string) => {
      setBusy(true);
      setProblem(null);
      try {
        await deleteInvite(inviteId);
        // 끊긴 링크의 원문이 화면에 남아 있으면 안 된다 — 복사해서 보낼 수 있다
        setFreshToken((prev) => (prev?.inviteId === inviteId ? null : prev));
        await load();
      } catch (e) {
        setProblem(e instanceof Error ? e.message : "링크를 끊지 못했어요");
      } finally {
        setBusy(false);
      }
    },
    [deleteInvite, load],
  );

  const reissue = useCallback(
    async (invite: TripInvite) => {
      setBusy(true);
      setProblem(null);
      try {
        // 폐기 먼저. 발급이 먼저면 중간에 실패했을 때 쓸 수 있는 링크가 둘 남는다.
        await deleteInvite(invite.id);
        setFreshToken(null);
        setFreshToken(
          await postIssue({
            role: invite.role,
            label: invite.label ?? "",
            // 남은 기간이 아니라 **원래 폭**을 다시 준다 — 이유는 originalExpiryDays 주석에.
            expiresInDays: originalExpiryDays(invite),
          }),
        );
        await load();
      } catch (e) {
        setProblem(
          e instanceof Error ? e.message : "링크를 다시 만들지 못했어요",
        );
        // 폐기까지는 됐을 수 있다 — 목록을 다시 읽어 실제 상태를 보여준다
        await load();
      } finally {
        setBusy(false);
      }
    },
    [deleteInvite, postIssue, load],
  );

  const dismissFreshToken = useCallback(() => setFreshToken(null), []);

  return {
    invites,
    loading,
    busy,
    problem,
    freshToken,
    issue,
    revoke,
    reissue,
    dismissFreshToken,
  };
}
