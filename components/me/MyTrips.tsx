"use client";

// [마이페이지] 내 여행 — 이 폰에 저장한 여행 + (서버가 연결돼 있으면) 공유·참여한 여행. (2026-11-17)
//
// · 이 폰의 여행: 열기 · 지우기(카드 안에서 한 번 더 묻는다 — 되돌릴 수 없다).
// · 서버 여행: 열기만. 서버 여행을 지우는 기능은 아직 없다(Codex 계획 검증) — 지우기 버튼을 그리지 않는다.
// · 서버에 공유한 폰 여행은 "공유됨"으로 한 줄만(서버 목록에서 같은 여행은 빼서 두 번 안 보이게).
import Link from "next/link";
import { useEffect, useState } from "react";
import { CloudUpload, FolderHeart, Plus, Smartphone, Trash2 } from "lucide-react";
import { listLocalTrips, removeLocalTrip, type LocalTripSummary } from "@/modules/trip/localTrips";
import { journalStorageKey } from "@/modules/trip/journal";
import { noteBackupKey, noteStorageKey } from "@/modules/trip/stopNotes";
import { deletePlacePhotosFor } from "@/components/trip/LocalPlacePhoto";
import { ROLE_LABEL } from "@/modules/party/permissions";
import { markDirection } from "@/modules/shell/navDirection";
import type { TripRole } from "@/types";

interface ServerTrip {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  updatedAt: string;
  role: TripRole;
  dayCount: number;
  stopCount: number;
}

type Remote = { kind: "loading" } | { kind: "ready"; trips: ServerTrip[] } | { kind: "off" };

export default function MyTrips() {
  const [local, setLocal] = useState<LocalTripSummary[] | null>(null);
  const [remote, setRemote] = useState<Remote>({ kind: "loading" });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      try {
        setLocal(listLocalTrips(localStorage));
      } catch {
        setLocal([]);
      }
    };
    read();
    // 다른 탭에서 여행을 만들거나 지우면 바로 반영
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/trips", { cache: "no-store" })
      .then(async (res) => {
        if (!alive) return;
        if (!res.ok) return setRemote({ kind: "off" });
        const data = (await res.json()) as { trips?: ServerTrip[] };
        setRemote({ kind: "ready", trips: data.trips ?? [] });
      })
      .catch(() => alive && setRemote({ kind: "off" }));
    return () => {
      alive = false;
    };
  }, []);

  function remove(localId: string) {
    let removed = false;
    setFailed(null); // 다시 시도해 성공하면 지난 실패 안내를 지운다(Codex 재검증)
    try {
      removed = removeLocalTrip(localStorage, localId);
      if (!removed) throw new Error("not removed");
      // 이 여행 키로 쓴 여행 기록·장소 메모·사진도 같이(Codex 결과 검증 — 지운 여행의 흔적이 남았다).
      //   공유한 여행이면 서버 저장 때 이미 서버 id 키로 복사돼 있어 여기 것은 남은 사본이다.
      for (const key of [journalStorageKey(localId), noteStorageKey(localId), noteBackupKey(localId)]) {
        localStorage.removeItem(key);
      }
      setLocal(listLocalTrips(localStorage));
    } catch {
      /* 저장소가 막힌 브라우저 — 여행 자체를 못 지웠으면 사진도 건드리지 않는다 */
    }
    if (removed) void deletePlacePhotosFor(localId);
    else setFailed(localId);
    setConfirmId(null);
  }

  const sharedIds = new Set((local ?? []).map((t) => t.serverId).filter(Boolean));
  const serverOnly = remote.kind === "ready" ? remote.trips.filter((t) => !sharedIds.has(t.id)) : [];

  return (
    <section className="glass-card mt-3 p-5" aria-labelledby="me-trips">
      <div className="flex items-center justify-between gap-2">
        <h2 id="me-trips" className="flex items-center gap-2 text-sm font-semibold text-ink">
          <FolderHeart aria-hidden size={16} strokeWidth={1.75} /> 내 여행
        </h2>
        <Link
          href="/trip/new"
          onClick={() => markDirection("forward")}
          className="btn-glass inline-flex items-center gap-1 px-3 py-1.5 text-xs"
        >
          <Plus aria-hidden size={14} strokeWidth={1.75} /> 새 여행
        </Link>
      </div>

      {local === null ? (
        <p className="mt-3 text-xs text-muted">불러오는 중…</p>
      ) : local.length === 0 && serverOnly.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
          아직 만든 여행이 없어요. 새 여행을 만들면 이 폰에 자동으로 저장돼요.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {local.map((t) => (
            <li key={t.localId} className="rounded-2xl border border-line/70 bg-surface/60 p-3">
              <div className="flex items-start gap-3">
                <Link
                  href={t.serverId ? `/trip/${t.serverId}` : `/trip/local/${t.localId}`}
                  onClick={() => markDirection("forward")}
                  className="min-w-0 flex-1"
                >
                  <span className="block truncate text-sm font-semibold text-ink">{t.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {t.startDate} ~ {t.endDate} · {t.dayCount}일 · {t.stopCount}곳
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-soft">
                    {t.serverId ? (
                      <>
                        <CloudUpload aria-hidden size={12} strokeWidth={1.75} /> 일행과 공유됨
                      </>
                    ) : (
                      <>
                        <Smartphone aria-hidden size={12} strokeWidth={1.75} /> 이 폰에 저장 ·{" "}
                        {new Date(t.updatedAt).toLocaleDateString("ko-KR")}
                      </>
                    )}
                  </span>
                </Link>
                {confirmId !== t.localId && (
                  <button
                    type="button"
                    onClick={() => setConfirmId(t.localId)}
                    aria-label={`${t.title} 이 폰에서 지우기`}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft hover:text-ink"
                  >
                    <Trash2 aria-hidden size={16} strokeWidth={1.5} />
                  </button>
                )}
              </div>
              {confirmId === t.localId && (
                <div className="mt-2 rounded-xl bg-paper-soft p-3">
                  <p className="text-xs text-ink">
                    이 폰에서 <strong>{t.title}</strong>을(를) 지울까요? 되돌릴 수 없어요.
                    {t.serverId && " 일행과 공유한 여행은 서버에 그대로 남아요."}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => setConfirmId(null)} className="btn-glass flex-1 px-3 py-2 text-xs">
                      그대로 둘게요
                    </button>
                    <button type="button" onClick={() => remove(t.localId)} className="btn-solid flex-1 px-3 py-2 text-xs">
                      지우기
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
          {serverOnly.map((t) => (
            <li key={t.id}>
              <Link
                href={`/trip/${t.id}`}
                onClick={() => markDirection("forward")}
                className="block rounded-2xl border border-line/70 bg-surface/60 p-3"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-ink">{t.title}</span>
                  <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
                    {ROLE_LABEL[t.role]}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {t.startDate} ~ {t.endDate} · {t.dayCount}일 · {t.stopCount}곳
                </span>
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-soft">
                  <CloudUpload aria-hidden size={12} strokeWidth={1.75} /> 일행과 같이 짜는 여행
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-xs text-status-down">
          이 브라우저에서 여행을 지우지 못했어요. 잠시 뒤 다시 해 주세요.
        </p>
      )}
      {remote.kind === "off" && (
        <p className="mt-2 text-[11px] text-muted-soft">일행과 공유한 여행은 서버가 연결되면 여기에 같이 보여요.</p>
      )}
    </section>
  );
}
