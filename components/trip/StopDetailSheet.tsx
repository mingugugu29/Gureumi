"use client";

// [여행루트] 장소 상세 시트 — 카드를 누르면 올라온다. (V6-b)
//
// 화면 모양은 InviteSheet·MemberSheet·StopSearchSheet 와 같다(폰: 아래에서 올라오는 시트 /
//   넓은 화면: 가운데 카드). 편집기에서 올라오는 판이 넷인데 모양이 다르면 그중 하나는
//   "다른 화면"처럼 느껴져서 돌아올 길을 찾게 된다.
//
// 📌 이 시트가 하는 일은 셋이다
//   ① 아는 걸 보여준다(이름·분류·평점·메모·담은 사람·투표자)
//   ② 모르는 걸 **왜 모르는지** 밝힌다(사진·영업시간 — 판정은 stopDetail.ts)
//   ③ 여기서만 할 수 있는 일: **메모 고치기**(권한 stop:note — 목록 카드에는 자리가 없다)
//
// 💰 사진은 **탭했을 때 1장만** 불러온다(기획서 §8-2 1번 — Place Photos 는 월 1,000장).
//    시트를 열자마자 깔면 "탭했을 때"라는 규칙이 이름만 남는다.
import { Camera, ExternalLink, ThumbsUp, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ActorRef, Stop, TripMember, TripRole } from "@/types";
import { CATEGORY_MARKER } from "@/modules/map/markers";
import { photoProxyPath } from "@/modules/recommendation/photo";
import { can, denialReason } from "@/modules/party/permissions";
import { sameActor } from "@/modules/party/identity";
import { hasVoted, stopVoterText, voteCount } from "@/modules/party/votes";
import { useStopDetail } from "@/modules/trip/useStopDetail";
import { LOCAL_ONLY_NOTICE } from "@/modules/trip/stopNotes";
import LocalPlacePhoto from "./LocalPlacePhoto";
import {
  NOTE_MAX_LENGTH,
  hoursForDate,
  hoursMissingText,
  noteChanged,
  noteProblem,
  normalizeNote,
  photoState,
  photoStateText,
  priceLevelText,
  ratingText,
} from "@/modules/trip/stopDetail";

/** 메모 저장 결과. "recovered" = 손상된 저장본을 보관해 두고 새로 저장했다. */
export type NoteSaveResult = "saved" | "recovered" | "failed" | "denied";

const NOTE_RESULT_TEXT: Record<NoteSaveResult, string> = {
  saved: "이 브라우저에 저장했어요.",
  recovered: "저장했어요. 읽지 못한 예전 메모는 따로 보관해 뒀어요.",
  failed: "저장하지 못했어요. 브라우저 저장 공간이나 사생활 보호 설정을 확인해 주세요.",
  denied: "메모를 고칠 권한이 없어요.",
};

export interface StopDetailSheetProps {
  stop: Stop;
  /** 내가 첨부한 사진을 브라우저(IndexedDB)에 저장할 때 쓰는 키. */
  photoKey: string;
  /** 이 방문지가 속한 Day 번호 — 제목에 쓴다(전체 보기에서 어느 날인지 헷갈리면 안 된다). */
  dayIndex: number;
  /** 그 Day 의 날짜(`YYYY-MM-DD`). 미정이면 빈 문자열 — 그러면 영업시간을 그날로 못 집는다. */
  dayDate: string;
  role: TripRole;
  me: ActorRef | null;
  members: readonly TripMember[];
  onVote: () => void;
  onNote: (note: string | null) => NoteSaveResult;
  onDelete: () => void;
  onClose: () => void;
}

export default function StopDetailSheet({
  stop,
  photoKey,
  dayIndex,
  dayDate,
  role,
  me,
  members,
  onVote,
  onNote,
  onDelete,
  onClose,
}: StopDetailSheetProps) {
  const { place } = stop;
  const detail = useStopDetail(place.placeId);

  /** 사진을 **탭했는가**. 누르기 전에는 불러오지 않는다(§8-2 1번). */
  const [photoOpened, setPhotoOpened] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [noteDraft, setNoteDraft] = useState(stop.note ?? "");
  const [noteStatus, setNoteStatus] = useState<{ text: string; failed: boolean } | null>(null);

  // Esc 로 닫는다 (다른 시트와 같은 이유 — 일정으로 돌아가고 싶은 게 가장 흔하다)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const meta = CATEGORY_MARKER[place.category];
  // 상세를 받았으면 그 값이 더 새것이다. 못 받았으면 카드가 들고 있던 값으로 간다.
  const rating = ratingText(
    detail.details?.rating ?? place.rating,
    detail.details?.userRatingCount ?? place.userRatingCount,
  );
  const price = priceLevelText(detail.details?.priceLevel ?? place.priceLevel);
  const hours = detail.details?.openingHours ?? place.openingHours;
  const todayHours = hoursForDate(hours, dayDate);
  const mapsUri = detail.details?.googleMapsUri ?? place.googleMapsUri;

  const photoName = detail.details?.photoName ?? place.photoName;
  const photo = photoState({
    placeId: place.placeId,
    photoName,
    loading: detail.loading,
    note: detail.note,
  });

  const canVote = can(role, "stop:vote");
  const canNote = can(role, "stop:note");
  const canDelete = can(role, "stop:delete");
  const iVoted = hasVoted(stop.voters, me);
  const voterText = stopVoterText(stop, members, me);
  const addedByName = stop.addedBy
    ? sameActor(stop.addedBy, me)
      ? "나"
      : (members.find((m) => sameActor(m.actor, stop.addedBy))?.displayName ??
        null)
    : null;

  const draftProblem = noteProblem(noteDraft);

  function saveNote() {
    if (draftProblem) return;
    if (!noteChanged(noteDraft, stop.note)) return;
    const result = onNote(normalizeNote(noteDraft));
    setNoteStatus({ text: NOTE_RESULT_TEXT[result], failed: result === "failed" || result === "denied" });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={place.name ?? "장소 상세"}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl glass-sheet p-5 pb-safe lg:max-w-lg lg:rounded-3xl lg:pb-5"
      >
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Day{dayIndex}</p>
            <h2 className="mt-0.5 break-keep text-lg font-bold tracking-tightish text-ink">
              {place.name ?? "이름 없는 장소"}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>
                <span aria-hidden>{meta.emoji}</span> {meta.labelKo}
              </span>
              {rating && <span className="text-amber-600">{rating}</span>}
              {price && <span>{price}</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft"
          >
            <X aria-hidden size={18} strokeWidth={1.75} />
          </button>
        </header>

        {/* ── 사진 — 누르기 전에는 **부르지 않는다** (§8-2 1번) ── */}
        <section className="mt-4">
          <h3 className="mb-2 text-xs font-semibold text-ink">장소 제공 사진</h3>
          {photo === "ready" && !photoOpened && (
            <button
              type="button"
              onClick={() => setPhotoOpened(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-paper-soft px-4 py-5 text-sm font-medium text-muted transition hover:border-brand-300 hover:text-brand-700"
            >
              <Camera aria-hidden size={16} strokeWidth={1.75} /> 사진 보기
              {/* 왜 한 장인지 적어 둔다 — "한 장밖에 안 나오네"를 고장으로 읽지 않게. */}
              <span className="text-xs text-muted-soft">(1장)</span>
            </button>
          )}

          {photo === "ready" && photoOpened && !photoFailed && (
            // eslint-disable-next-line @next/next/no-img-element -- 내부 프록시 경로(최적화 불필요)
            <img
              src={photoProxyPath(photoName!, 800)}
              alt={place.name ?? "장소 사진"}
              loading="lazy"
              onError={() => setPhotoFailed(true)}
              className="h-48 w-full rounded-2xl object-cover"
            />
          )}

          {/* 못 보여주는 경우는 **이유를 적는다.** 빈 자리만 두면 고장으로 읽힌다. */}
          {(photo !== "ready" || photoFailed) && (
            <p className="rounded-2xl border border-dashed border-line bg-paper-soft px-4 py-4 text-center text-xs leading-relaxed text-muted-soft">
              {photoFailed ? "사진을 불러오지 못했어요" : photoStateText(photo)}
            </p>
          )}
        </section>

        <LocalPlacePhoto photoKey={photoKey} canUpload={canNote} />

        {/* ── 영업시간 ── */}
        <section className="mt-4">
          <h3 className="text-xs font-semibold text-ink">영업시간</h3>
          {todayHours ? (
            <>
              <p className="mt-1 text-sm text-ink">{todayHours}</p>
              <details className="mt-1">
                <summary className="cursor-pointer text-xs text-muted hover:text-brand-700">
                  이번 주 전체 보기
                </summary>
                <ul className="mt-1.5 space-y-0.5">
                  {hours?.map((line) => (
                    <li key={line} className="text-xs text-muted">
                      {line}
                    </li>
                  ))}
                </ul>
              </details>
            </>
          ) : (
            <p className="mt-1 text-xs text-muted-soft">
              {hours && hours.length > 0
                ? // 받아 오긴 했는데 그날 줄을 못 집은 경우 — 날짜가 미정이면 여기로 온다
                  "이 날의 영업시간을 집지 못했어요 (여행 날짜가 정해지면 보여요)"
                : hoursMissingText(place.placeId, detail.loading, detail.note)}
            </p>
          )}
        </section>

        {/* ── 여행 메모 — 이 기기에 보관한다 ── */}
        <section className="mt-4">
          <h3 className="text-xs font-semibold text-ink">
            {canNote ? <label htmlFor="stop-note-input">여행 메모</label> : "여행 메모"}
          </h3>
          {canNote ? (
            <div className="mt-1">
              <p id="stop-note-hint" className="mb-1 text-xs text-muted">
                {LOCAL_ONLY_NOTICE}
              </p>
              <textarea
                id="stop-note-input"
                aria-describedby="stop-note-hint stop-note-count"
                value={noteDraft}
                onChange={(e) => { setNoteDraft(e.target.value); setNoteStatus(null); }}
                rows={3}
                placeholder="이곳에서 기억하고 싶은 일이나 일행에게 남길 말을 적어 주세요"
                className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none transition focus:border-brand-400"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <span
                  id="stop-note-count"
                  className={[
                    "text-xs",
                    draftProblem ? "text-red-500" : "text-muted-soft",
                  ].join(" ")}
                >
                  {draftProblem ??
                    `${noteDraft.trim().length}/${NOTE_MAX_LENGTH}`}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={saveNote}
                    disabled={Boolean(draftProblem) || !noteChanged(noteDraft, stop.note)}
                    className="rounded-lg bg-ink px-3 py-1 text-xs font-semibold text-paper transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    메모 저장
                  </button>
                </div>
              </div>
              <p
                role={noteStatus?.failed ? "alert" : "status"}
                className={["mt-1 min-h-4 text-xs", noteStatus?.failed ? "text-red-600" : "text-muted"].join(" ")}
              >
                {noteStatus?.text}
              </p>
            </div>
          ) : (
            <>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">
                {stop.note ?? <span className="text-muted-soft">아직 메모가 없어요</span>}
              </p>
              <p className="mt-1 text-xs text-muted-soft">{denialReason(role, "stop:note")}</p>
            </>
          )}
        </section>

        {/* ── 일행 — 누가 담았고 누가 좋아하나 ── */}
        <section className="mt-4 rounded-2xl bg-paper-soft p-3">
          <p className="text-xs text-muted">
            {addedByName ? (
              <>
                <strong className="font-semibold text-ink">{addedByName}</strong>
                가 담은 곳
              </>
            ) : (
              "담은 사람을 알 수 없어요"
            )}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onVote}
              disabled={!canVote}
              title={denialReason(role, "stop:vote") ?? undefined}
              aria-pressed={iVoted}
              className={[
                "flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition",
                iVoted ? "bg-brand-600 text-white" : "bg-surface text-muted",
                canVote
                  ? "hover:bg-brand-50 hover:text-brand-700"
                  : "cursor-not-allowed opacity-60",
              ].join(" ")}
            >
              <ThumbsUp aria-hidden size={14} strokeWidth={1.75} className="mr-1 inline align-[-2px]" />{voteCount(stop.voters)}
            </button>
            {voterText && (
              <p className="min-w-0 truncate text-xs text-brand-700">
                {voterText}
              </p>
            )}
          </div>
        </section>

        {/* ── 바깥으로 나가는 길 ── */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {mapsUri && (
            <a
              href={mapsUri}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-brand-700 transition hover:border-brand-300"
            >
              구글지도에서 열기 <ExternalLink aria-hidden size={12} strokeWidth={1.75} className="ml-0.5 inline align-[-1px]" />
            </a>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                onDelete();
                onClose(); // 지운 장소의 상세를 계속 띄워 두면 그건 유령이다
              }}
              className="ml-auto rounded-xl px-3 py-2 text-xs font-medium text-muted transition hover:text-red-500"
            >
              일정에서 빼기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
