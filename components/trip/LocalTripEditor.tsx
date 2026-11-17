"use client";

// [내 여행] 이 폰에 저장한 여행 열기 — /trip/local/[id]. (2026-11-17 오너: 내 여행은 폰에 바로)
//
// 여행은 이 기기 저장소(localTrips.ts)에만 있어서 서버가 그릴 수 없다 → 첫 그림 뒤에 읽어서 편집기를 띄운다.
//   · 없으면(다른 기기·지운 여행) 안내
//   · 서버에 공유한 여행이면 그 여행(/trip/<uuid>)으로 보낸다 — 그 뒤로는 서버 여행이 원본(Codex 계획 검증)
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import RouteEditor from "./RouteEditor";
import { findLocalSummary, readLocalTrip, type LoadedLocalTrip } from "@/modules/trip/localTrips";
import { parseTripTab } from "@/modules/trip/tripTab";
import type { TripTab } from "@/modules/trip/tripTab";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "shared"; serverId: string }
  | { kind: "ready"; loaded: LoadedLocalTrip; tab: TripTab };

export default function LocalTripEditor({ localId }: { localId: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    try {
      const summary = findLocalSummary(localStorage, localId);
      if (summary?.serverId) {
        setState({ kind: "shared", serverId: summary.serverId });
        router.replace(`/trip/${summary.serverId}`);
        return;
      }
      const loaded = readLocalTrip(localStorage, localId);
      if (!loaded) return setState({ kind: "missing" });
      const tab = parseTripTab(new URLSearchParams(window.location.search).get("tab") ?? undefined);
      setState({ kind: "ready", loaded, tab });
    } catch {
      setState({ kind: "missing" });
    }
  }, [localId, router]);

  if (state.kind === "ready") {
    const { trip, summary } = state.loaded;
    return (
      <RouteEditor
        initialTrip={trip}
        recordKey={localId}
        role="owner"
        partyMock={false}
        initialTab={state.tab}
        local={{ id: localId, rev: summary.rev }}
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-16 pt-16 text-center">
      {state.kind === "loading" || state.kind === "shared" ? (
        <p className="text-sm text-muted">{state.kind === "shared" ? "공유된 여행을 여는 중…" : "여행을 여는 중…"}</p>
      ) : (
        <>
          <p className="text-base font-semibold text-ink">이 폰에 없는 여행이에요</p>
          <p className="mt-2 text-sm text-muted">
            다른 기기에서 만들었거나 지운 여행일 수 있어요. 폰에 저장한 여행은 그 기기에서만 열려요.
          </p>
          <Link href="/me" className="btn-solid mt-5 inline-flex px-4 py-2.5 text-sm">
            내 여행 보기
          </Link>
        </>
      )}
    </main>
  );
}
