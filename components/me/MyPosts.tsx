"use client";

// [마이페이지] 내가 올린 글 — 커뮤니티에 이 기기로 올린 글 모아 보기·내리기. (2026-11-17)
// 신원은 기기 쿠키라 다른 기기에서 올린 글은 안 보인다(로그인이 붙으면 계정으로 옮긴다).
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ImageIcon, Megaphone, Trash2 } from "lucide-react";
import { postedLabel, type SharedRouteView } from "@/modules/community/post";

type Remote = { kind: "loading" } | { kind: "ready"; routes: SharedRouteView[] } | { kind: "off" } | { kind: "error" };

export default function MyPosts() {
  const [remote, setRemote] = useState<Remote>({ kind: "loading" });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/community/routes?mine=1", { cache: "no-store" });
      if (res.status === 503) return setRemote({ kind: "off" });
      if (!res.ok) return setRemote({ kind: "error" });
      const data = (await res.json()) as { routes?: SharedRouteView[] };
      setRemote({ kind: "ready", routes: data.routes ?? [] });
    } catch {
      setRemote({ kind: "error" });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function remove(id: string) {
    setBusyId(id);
    setProblem(null);
    try {
      const res = await fetch(`/api/community/routes/${id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) {
        setProblem("내리지 못했어요. 잠시 뒤 다시 해 주세요");
        return;
      }
      setConfirmId(null);
      await load();
    } catch {
      setProblem("연결이 안 돼 내리지 못했어요");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="glass-card mt-3 p-5" aria-labelledby="me-posts">
      <h2 id="me-posts" className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Megaphone aria-hidden size={16} strokeWidth={1.75} /> 내가 올린 글
      </h2>

      {remote.kind === "loading" && <p className="mt-3 text-xs text-muted">불러오는 중…</p>}
      {remote.kind === "off" && (
        <p className="mt-3 text-xs text-muted">커뮤니티 서버가 연결되면 여기에서 내 글을 모아 볼 수 있어요.</p>
      )}
      {remote.kind === "error" && (
        <p className="mt-3 text-xs text-muted">
          불러오지 못했어요.{" "}
          <button type="button" onClick={() => void load()} className="font-medium text-ink underline">
            다시 시도
          </button>
        </p>
      )}
      {remote.kind === "ready" && remote.routes.length === 0 && (
        <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
          아직 올린 글이 없어요. 여행의 커뮤니티 탭에서 루트를 사진과 함께 올릴 수 있어요.
        </p>
      )}
      {remote.kind === "ready" && remote.routes.length > 0 && (
        <ul className="mt-3 space-y-2">
          {remote.routes.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line/70 bg-surface/60 p-3">
              <div className="flex items-start gap-3">
                {r.photos[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- 공개 버킷 사진(이미 줄여서 올림)
                  <img src={r.photos[0]} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-paper-soft text-muted-soft">
                    <ImageIcon aria-hidden size={18} strokeWidth={1.5} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{r.title}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {r.region} · {r.stopCount}곳 · 사진 {r.photos.length} · {postedLabel(r.createdAt)}
                  </p>
                </div>
                {confirmId !== r.id && (
                  <button
                    type="button"
                    onClick={() => setConfirmId(r.id)}
                    aria-label={`${r.title} 내리기`}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft hover:text-ink"
                  >
                    <Trash2 aria-hidden size={16} strokeWidth={1.5} />
                  </button>
                )}
              </div>
              {confirmId === r.id && (
                <div className="mt-2 rounded-xl bg-paper-soft p-3">
                  <p className="text-xs text-ink">커뮤니티에서 내릴까요? 사진도 같이 지워지고 되돌릴 수 없어요.</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => setConfirmId(null)} className="btn-glass flex-1 px-3 py-2 text-xs">
                      그대로 둘게요
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void remove(r.id)}
                      className="btn-solid flex-1 px-3 py-2 text-xs"
                    >
                      {busyId === r.id ? "내리는 중" : "내리기"}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {problem && <p className="mt-2 text-xs text-status-down">{problem}</p>}
      {remote.kind === "ready" && (
        <p className="mt-2 text-[11px] text-muted-soft">
          이 기기로 올린 글만 보여요. <Link href="/trip/demo?tab=community" className="underline">커뮤니티 둘러보기</Link>
        </p>
      )}
    </section>
  );
}
