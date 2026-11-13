"use client";

// [여행루트] 일행 목록을 불러오고 "나가기"를 다루는 훅. (V5-c)
//
// useInvites.ts 와 같은 이유로 화면에서 fetch 를 떼어냈다 — 호출 순서 규칙이 JSX
//   사이에 흩어지면 버튼을 하나 옮길 때 같이 깨진다.
//
// 이 훅이 들고 있는 규칙 하나: **나가기가 성공하면 목록을 다시 읽지 않는다.**
//   나간 직후의 "지금 상태"는 이 화면이 아니라 홈이다. 목록을 새로 읽으면 쿠키가
//   사라진 상태로 한 번 더 요청이 나가고, 그 응답은 주최자(목업 기본값)로 와서
//   방금 나간 사람이 주최자로 보인다 — 그 짧은 거짓말을 안 보여주려고 바로 넘긴다.
import { useCallback, useEffect, useState } from "react";
import type { ActorRef, TripMember, TripRole } from "@/types";

/** 서버가 알려주는 "나". 신원은 서버만 안다(members 라우트 주석). */
export interface MeInfo {
  actor: ActorRef;
  role: TripRole;
  displayName: string;
  /** 게스트 쿠키로 판정된 진짜 참여자인가. false = 목업 주최자 기본값. */
  joined: boolean;
}

export interface UseMembersResult {
  members: TripMember[];
  me: MeInfo | null;
  loading: boolean;
  busy: boolean;
  problem: string | null;
  /** 나가기. 성공하면 돌아갈 주소를 돌려준다(실패하면 null). */
  leave: () => Promise<string | null>;
  /** 내 구르미 바꾸기("모양:색"). 성공하면 true. */
  setGurumi: (gurumi: string) => Promise<boolean>;
}

/** 서버 응답에서 사람에게 보여줄 한 줄을 뽑는다. (useInvites 와 같은 모양) */
async function errorFrom(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string };
    if (json.error) return json.error;
  } catch {
    // 본문이 JSON 이 아닐 수 있다(502 등) — 아래 기본 문구로 떨어진다
  }
  return `요청이 실패했어요 (${res.status})`;
}

export function useMembers(tripId: string): UseMembersResult {
  const [members, setMembers] = useState<TripMember[]>([]);
  const [me, setMe] = useState<MeInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const base = `/api/trip/${encodeURIComponent(tripId)}/members`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(base);
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = (await res.json()) as { members: TripMember[]; me: MeInfo };
      setMembers(json.members);
      setMe(json.me);
      setProblem(null);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "일행을 불러오지 못했어요");
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  const leave = useCallback(async (): Promise<string | null> => {
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch(`${base}/me`, { method: "DELETE" });
      if (!res.ok) throw new Error(await errorFrom(res));
      const json = (await res.json()) as { path: string };
      return json.path;
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "나가지 못했어요");
      // 실패 사유가 권한(주최자는 못 나간다)일 수 있다 — 목록은 그대로 두고 문구만 띄운다
      return null;
    } finally {
      setBusy(false);
    }
  }, [base]);

  const setGurumi = useCallback(
    async (gurumi: string): Promise<boolean> => {
      setBusy(true);
      setProblem(null);
      try {
        const res = await fetch(`${base}/me`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ gurumi }),
        });
        if (!res.ok) throw new Error(await errorFrom(res));
        const json = (await res.json()) as { gurumi: string };
        // 목록의 내 줄만 바꾼다 — 다시 읽지 않아도 화면이 바로 따라온다
        setMembers((list) =>
          list.map((m) => (me && m.actor.kind === me.actor.kind && m.actor.id === me.actor.id ? { ...m, gurumi: json.gurumi } : m)),
        );
        return true;
      } catch (e) {
        setProblem(e instanceof Error ? e.message : "구르미를 바꾸지 못했어요");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [base, me],
  );

  return { members, me, loading, busy, problem, leave, setGurumi };
}
