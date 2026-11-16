"use client";

// [여행루트] 초대 링크로 들어온 사람의 참여 폼 — 닉네임 하나 받고 입장. (V5-c)
//
// 왜 입력칸이 하나뿐인가
//   여기는 앱의 **첫 화면**이다. 이 사람은 아직 우리 앱을 쓰기로 한 적이 없고,
//   친구가 보낸 링크를 눌렀을 뿐이다. 가입·로그인·약관을 세우면 거기서 절반이 돌아선다.
//   필요한 건 "일정에서 누가 누군지 알아볼 이름" 하나고, 그것조차 안 적어도 들어온다
//   (checkNickname 이 "익명"을 만들어 준다 — identity.ts 주석).
//
// 🔒 신원은 서버가 준다. 이 컴포넌트는 게스트 ID 를 만들지도, 받지도, 보내지도 않는다.
//    보내는 건 토큰과 닉네임뿐이고 돌아오는 건 쿠키(httpOnly)다.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { checkNickname, NICKNAME_MAX } from "@/modules/party/identity";
import { readNickname } from "@/modules/profile/nickname";
import { markDirection } from "@/modules/shell/navDirection";

export interface JoinFormProps {
  /** 주소에서 받은 토큰. 서버가 한 번 더 검증한다(도착 화면과 같은 순서). */
  token: string;
  /** 이 링크로 받게 될 권한 이름 — 버튼 위에서 마지막으로 확인시킨다. */
  roleLabel: string;
}

export default function JoinForm({ token, roleLabel }: JoinFormProps) {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // 내 정보에 저장해 둔 닉네임으로 미리 채운다(2026-11-16). 비어 있을 때만 — 이미 치고 있던 글은 덮지 않는다.
  useEffect(() => {
    const saved = readNickname(localStorage);
    if (saved) setNickname((cur) => cur || saved);
  }, []);

  /**
   * 입력 중 안내. 서버가 고쳐서 저장하기 **전에** 알려준다 —
   * 들어가고 나서 이름이 달라져 있으면 앱이 마음대로 바꾼 것처럼 보인다.
   */
  const hint = nickname ? checkNickname(nickname).problem : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, nickname }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(json?.error ?? `참여하지 못했어요 (${res.status})`);
      }
      const json = (await res.json()) as { path: string };

      // 들어가는 길이므로 앞으로 미끄러진다(§모바일 흐름).
      markDirection("forward");
      // replace 인 이유: 참여를 마친 뒤 뒤로가기로 이 화면에 돌아오면 이미 쓴 링크로
      //   다시 참여하는 모양이 된다. 들어왔으면 이 화면은 이력에서 비켜야 한다.
      router.replace(json.path);
      // 서버 컴포넌트(편집기)가 **새 쿠키로** 권한을 다시 판정하게 한다.
      //   이게 없으면 캐시된 화면이 그려져서 방금 받은 권한이 반영되지 않는다.
      router.refresh();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "참여하지 못했어요");
      setBusy(false);
    }
    // 성공하면 busy 를 풀지 않는다 — 이동하는 동안 버튼이 다시 눌리면 두 번 들어간다
  }

  return (
    <form onSubmit={submit} className="mt-5">
      <label className="block">
        <span className="text-xs font-medium text-muted">
          일정에서 보일 이름 (안 적어도 들어올 수 있어요)
        </span>
        <input
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="민영"
          maxLength={200}
          autoComplete="nickname"
          disabled={busy}
          className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-3 text-sm text-ink placeholder:text-muted-soft disabled:opacity-60"
        />
      </label>
      {hint && (
        <p className="mt-1 text-xs text-muted-soft">
          {hint}
          {nickname.length > NICKNAME_MAX && ` (${NICKNAME_MAX}자)`}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="mt-4 w-full rounded-xl bg-ink px-4 py-3.5 text-sm font-semibold text-paper transition hover:bg-brand-600 disabled:opacity-50"
      >
        {busy ? "들어가는 중…" : `${roleLabel} 권한으로 참여하기`}
      </button>

      {problem && (
        <p className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-400/15 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {problem}
        </p>
      )}

      <p className="mt-3 text-center text-xs text-muted-soft">
        가입이나 로그인은 없어요. 이 브라우저에 참여 기록만 남습니다.
      </p>
    </form>
  );
}
