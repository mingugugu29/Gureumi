"use client";

// [여행루트] 편집기의 "💾 저장" — 여행 루트를 **Supabase 에** 저장한다(/api/trips, 0005).
//
// 자동 저장이 아니라 **누를 때 저장**이다(2026-11-13 Codex 계획 리뷰).
//   자동 저장은 디바운스 사이에 창을 닫으면 마지막 편집이 사라지고, 두 사람이 같은 여행을
//   열어 두면 서로 덮어쓴다. 누를 때 저장 + "저장 안 된 변경" 표시 + 창 닫기 경고로 간다.
//   두 곳에서 저장하면 서버가 409 로 알려준다 → "그래도 저장"을 눌러야만 덮어쓴다.
//
// 처음 저장하면 여행이 새 uuid 를 받고 /trip/[id] 로 옮겨 간다. 그때 아직 브라우저에만 있는
//   여행 기록·사진을 새 키로 **복사**한다(서버로 옮기는 건 다음 단계).
// 보기 전용은 원본을 바꾸지 못한다 — 대신 **내 여행으로 복사**(새 여행 저장)만 할 수 있다.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CloudUpload, Copy, Loader2 } from "lucide-react";
import type { Trip, TripRole } from "@/types";
import { can } from "@/modules/party/permissions";
import { copyJournal } from "@/modules/trip/journal";
import { photoStorageKey } from "@/modules/trip/stopNotes";
import { applyIdMap, changedStopIds, tripToPayload, type SaveResponse } from "@/modules/trip/tripRows";
import { markDirection } from "@/modules/shell/navDirection";
import { copyPlacePhotos } from "./LocalPlacePhoto";

export interface SaveTripControlProps {
  trip: Trip;
  /** 브라우저 쪽 기록(여행 기록·사진)이 지금 쓰는 키. */
  recordKey: string;
  role: TripRole;
  /** 이미 저장한 여행이면 그 정보. 처음 저장 전이면 null. */
  saved: { id: string; updatedAt: string } | null;
  /** 갱신 저장이 끝났을 때 — 새 uuid 를 편집기 상태에 반영하라고 매핑을 넘긴다. */
  onSaved: (result: SaveResponse) => void;
}

/** "바뀌었나"만 본다. id 는 저장 뒤 uuid 로 바뀌므로 매핑을 적용한 뒤 비교한다. */
function fingerprint(trip: Trip): string {
  return JSON.stringify(tripToPayload(trip));
}

type Problem = { code: string; message: string };

const NOTICE_KEY = "gurumi:save-notice";

async function send(url: string, method: "POST" | "PUT", body: unknown): Promise<{ ok: true; data: SaveResponse } | { ok: false; problem: Problem }> {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: data as SaveResponse };
    return { ok: false, problem: { code: data?.code ?? "failed", message: data?.error ?? "저장하지 못했어요." } };
  } catch {
    return { ok: false, problem: { code: "network", message: "인터넷 연결을 확인하고 다시 눌러 주세요." } };
  }
}

export default function SaveTripControl({ trip, recordKey, role, saved, onSaved }: SaveTripControlProps) {
  const router = useRouter();
  const current = useMemo(() => fingerprint(trip), [trip]);
  const [baseline, setBaseline] = useState(current);
  const [updatedAt, setUpdatedAt] = useState(saved?.updatedAt ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [done, setDone] = useState(false);
  /** 지금 화면의 여행 — 첫 저장 응답을 기다리는 사이 바뀌었는지 보려고 든다. */
  const latest = useRef(trip);
  latest.current = trip;

  /**
   * 첫 저장(POST)은 됐는데 아직 새 주소로 옮겨 가지 않은 여행.
   *   POST 뒤 바뀐 내용을 이어서 저장(PUT)하다 실패하면 **옮겨 가지 않고 여기 머문다** —
   *   그냥 옮기면 그 편집이 사라진다. 다시 누르면 이 id 로 이어서 저장한다(새 여행을 또 만들지 않는다).
   */
  const [created, setCreated] = useState<{ id: string } | null>(null);
  const target = saved ?? created;

  // 저장한 여행에서 편집 권한이 없으면 "갱신"이 아니라 "내 여행으로 복사"다. 방금 만든 여행은 내 것이다.
  const canUpdate = Boolean(created) || (Boolean(saved) && can(role, "stop:add"));
  const dirty = current !== baseline;

  useEffect(() => {
    if (!dirty && !created) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, created]);

  function leaveFor(id: string) {
    setBaseline(fingerprint(latest.current)); // 이동하기 전에 창 닫기 경고를 끈다
    setCreated(null);
    markDirection("forward");
    router.replace(`/trip/${id}`);
  }

  function rememberNotice(message: string) {
    try {
      sessionStorage.setItem(NOTICE_KEY, message);
    } catch {
      /* 안내를 못 남겨도 저장은 끝났다 */
    }
  }

  async function saveAsNew() {
    const sent = trip;
    const result = await send("/api/trips", "POST", { trip: tripToPayload(sent) });
    if (!result.ok) return setProblem(result.problem);
    const { data } = result;

    // 브라우저에만 있는 기록·사진을 새 키로 옮겨 적는다. 실패해도 여행은 이미 저장됐다 — 알리기만 한다.
    const journalOk = copyJournal(recordKey, data.id, data.dayIds, () => window.localStorage);
    const photos = await copyPlacePhotos(
      Object.entries(data.stopIds).map(([from, to]) => [photoStorageKey(recordKey, from), photoStorageKey(data.id, to)] as const),
    ).catch(() => ({ copied: 0, failed: 1 }));
    if (!journalOk || photos.failed > 0) {
      rememberNotice("여행은 저장했어요. 다만 이 브라우저에 남긴 여행 기록이나 사진 일부를 옮기지 못했어요 — 원래 화면에는 그대로 남아 있어요.");
    }

    // 여기부터 이 화면의 여행은 "저장된 여행"이다 — 새 uuid 를 편집기 상태에 반영해 둔다.
    onSaved(data);
    setCreated({ id: data.id });
    setUpdatedAt(data.updatedAt);
    setBaseline(fingerprint(applyIdMap(sent, data)));

    // 응답을 기다리는 동안 화면은 가려 두지만(오버레이), 그새 바뀐 게 있으면 **옮겨 가기 전에 이어서 저장**한다.
    if (fingerprint(latest.current) !== fingerprint(sent)) {
      const ok = await update(false, { id: data.id, expectedUpdatedAt: data.updatedAt, trip: applyIdMap(latest.current, data) });
      if (!ok) return; // 머문다 — 문제는 update 가 띄웠다
    }
    leaveFor(data.id);
  }

  /** 저장한(또는 방금 만든) 여행을 갱신한다. 성공하면 true. */
  async function update(
    force: boolean,
    override?: { id: string; expectedUpdatedAt: string; trip: Trip },
  ): Promise<boolean> {
    const id = override?.id ?? target?.id;
    if (!id) return false;
    const sent = override?.trip ?? trip;
    const result = await send(`/api/trips/${id}`, "PUT", {
      trip: tripToPayload(sent),
      expectedUpdatedAt: override?.expectedUpdatedAt ?? updatedAt,
      force,
    });
    if (!result.ok) {
      setProblem(
        saved
          ? result.problem
          : { ...result.problem, message: `여행은 만들어졌지만, 그 뒤 바꾼 내용은 아직 저장하지 못했어요. ${result.problem.message} 다시 눌러 주세요.` },
      );
      return false;
    }
    const { data } = result;
    // 이번 저장에서 새로 담은 방문지는 uuid 를 새로 받았다 — 사진도 그 id 로 옮긴다.
    //   방금 만든 여행이면 사진 키도 새 여행 키로 간다(원래 화면의 키 → 새 여행 키).
    const photoTarget = saved ? recordKey : id;
    const photos = await copyPlacePhotos(
      changedStopIds(data.stopIds).map(([from, to]) => [photoStorageKey(recordKey, from), photoStorageKey(photoTarget, to)] as const),
    ).catch(() => ({ copied: 0, failed: 1 }));
    setUpdatedAt(data.updatedAt);
    setBaseline(fingerprint(applyIdMap(sent, data)));
    onSaved(data);
    if (photos.failed > 0) {
      const message = "저장했어요. 다만 새로 담은 장소의 사진 일부를 옮기지 못했어요.";
      if (saved) setProblem({ code: "notice", message });
      else rememberNotice(message);
    }
    setDone(true);
    return true;
  }

  // 첫 저장 직후 옮겨 온 화면에서, 남겨 둔 안내를 한 번 보여준다.
  useEffect(() => {
    if (!saved) return;
    try {
      const message = sessionStorage.getItem(NOTICE_KEY);
      if (message) {
        sessionStorage.removeItem(NOTICE_KEY);
        setProblem({ code: "notice", message });
      }
    } catch {
      /* 무시 */
    }
  }, [saved]);

  async function handleSave(force = false) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setDone(false);
    try {
      if (created) {
        if (await update(force)) leaveFor(created.id); // 이어서 저장이 되면 그제야 옮겨 간다
      } else if (canUpdate) await update(force);
      else await saveAsNew();
    } finally {
      setBusy(false);
    }
  }

  // 버튼 모양(2026-11-16 오너: "저장 버튼이 너무 투박해") — 꽉 찬 띠 대신 작은 알약.
  //   저장할 게 있으면 진한 알약(btn-solid), 저장돼 있으면 유리 알약 + 초록 점, 복사는 유리 알약.
  const kind: "busy" | "copy" | "clean" | "save" = busy
    ? "busy"
    : saved && !canUpdate
      ? "copy"
      : saved && !dirty
        ? "clean"
        : "save";
  const label = { busy: "저장 중", copy: "내 여행으로 복사", clean: "저장됨", save: "저장" }[kind];
  const Icon = { busy: Loader2, copy: Copy, clean: Check, save: CloudUpload }[kind];
  const status = problem
    ? null
    : done && !dirty
      ? "저장했어요"
      : saved
        ? canUpdate
          ? dirty
            ? "저장 안 된 변경이 있어요"
            : "저장된 여행이에요"
          : "보기 전용 — 복사하면 내 여행이 돼요"
        : "저장하면 내 여행에 남아요";

  return (
    <div className="flex flex-col items-end">
      {/* 첫 저장 중에는 화면을 가린다 — 응답이 오면 새 주소로 옮겨 가므로, 그 사이 편집은 잃기 쉽다. */}
      {busy && !saved && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 grid place-items-center bg-paper/60 backdrop-blur-[2px]"
        >
          <span className="glass-card inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-ink">
            <Loader2 aria-hidden size={16} strokeWidth={1.75} className="animate-spin" />
            여행을 저장하는 중…
          </span>
        </div>
      )}
      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={busy || (canUpdate && !dirty && !problem)}
        aria-describedby="save-trip-status"
        className={[
          "relative px-4 py-2 text-sm disabled:cursor-default",
          kind === "save" ? "btn-solid" : "btn-glass",
          kind === "clean" ? "text-muted" : "",
        ].join(" ")}
      >
        <Icon
          aria-hidden
          size={16}
          strokeWidth={1.75}
          className={kind === "busy" ? "animate-spin" : undefined}
        />
        {label}
        {/* 상태 점 — 저장됨은 초록, 저장한 여행에 안 저장된 변경이 있으면 파랑 */}
        {kind === "clean" && <span aria-hidden className="status-dot" />}
        {kind === "save" && saved && dirty && (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-paper bg-brand-500"
          />
        )}
      </button>
      {/* 평소 안내는 폰에서 숨긴다 — 버튼 셋이 나란히 있어 두 줄로 접힌다. 알아야 하는 것
          (저장 안 된 변경·저장 완료)은 폰에서도 보인다. */}
      <p
        id="save-trip-status"
        role="status"
        className={[
          "mt-1 text-center text-[11px] text-muted sm:text-right",
          (saved && canUpdate && dirty) || (done && !dirty) ? "" : "sr-only sm:not-sr-only",
        ].join(" ")}
      >
        {status}
      </p>
      {problem && (
        <p role="alert" className="mt-1 max-w-xs text-xs text-amber-700">
          {problem.message}
          {problem.code === "conflict" && " 그대로 저장하면 그쪽 변경이 사라져요."}
          {problem.code === "conflict" && (
            <button type="button" onClick={() => void handleSave(true)} className="ml-1 font-semibold underline">
              그래도 저장
            </button>
          )}
        </p>
      )}
    </div>
  );
}
