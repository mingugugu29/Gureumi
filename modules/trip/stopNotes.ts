// [여행루트] 장소 메모·사진의 **브라우저 로컬 저장** 규칙. (Supabase 연결 전 임시)
// 순수함수 — 단위 테스트 대상. 브라우저 API(localStorage·IndexedDB)는 부르지 않는다.
//
// ⚠️ 여기 저장한 메모·사진은 이 브라우저에만 남는다. 다른 일행에게 공유되지 않는다.
//    새 Supabase 프로젝트를 붙이면 이 파일의 저장 키 대신 서버 행으로 옮긴다.
import { z } from "zod";
import { NOTE_MAX_LENGTH } from "./stopDetail";

/** 화면에 그대로 보여주는 "로컬 저장" 안내 문구 — 두 군데(메모·사진)가 같은 말을 하게 둔다. */
export const LOCAL_ONLY_NOTICE = "이 브라우저에만 저장돼요 · 다른 일행에게는 아직 공유되지 않아요";

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function noteStorageKey(recordKey: string): string {
  return `gurumi:stop-notes:${recordKey}`;
}

/** 손상된 원본을 지우기 전에 옮겨 두는 자리. 덮어쓰기 전에 한 번만 보관한다. */
export function noteBackupKey(recordKey: string): string {
  return `${noteStorageKey(recordKey)}:damaged-backup`;
}

export function photoStorageKey(recordKey: string, stopId: string): string {
  return `${recordKey}:${stopId}`;
}

const noteValue = z.string().max(NOTE_MAX_LENGTH).nullable();

export interface SavedNotes {
  notes: Record<string, string | null>;
  /** 저장된 값 일부(또는 전부)를 읽지 못했다. 그 값은 `notes` 에서 빠져 있다. */
  damaged: boolean;
}

/**
 * localStorage 원문 → 장소별 메모.
 * 던지지 않는다: 일부가 깨졌으면 읽을 수 있는 것만 살리고 `damaged` 로 알린다.
 *   던지면 저장 버튼이 영영 실패해서 사용자가 빠져나올 길이 없다.
 */
export function readSavedNotes(raw: string | null): SavedNotes {
  if (!raw) return { notes: {}, damaged: false };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { notes: {}, damaged: true };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { notes: {}, damaged: true };
  }
  const notes: Record<string, string | null> = {};
  let damaged = false;
  for (const [stopId, value] of Object.entries(parsed)) {
    const ok = noteValue.safeParse(value);
    if (ok.success) notes[stopId] = ok.data;
    else damaged = true;
  }
  return { notes, damaged };
}

/** 저장된 메모를 일정에 덮어쓴다. 저장 기록이 없는 장소는 원래 메모를 그대로 둔다. */
export function applySavedNotes<T extends { id: string; note: string | null }>(
  stops: readonly T[],
  notes: Record<string, string | null>,
): T[] {
  return stops.map((stop) =>
    Object.hasOwn(notes, stop.id) ? { ...stop, note: notes[stop.id] } : stop,
  );
}

/**
 * 메모 하나를 고친 뒤 저장할 원문.
 * 원본이 손상돼 있었다면 `backup` 에 원문을 돌려준다 — 부르는 쪽이 덮어쓰기 **전에** 보관한다.
 */
export function nextSavedNotes(
  raw: string | null,
  stopId: string,
  note: string | null,
): { serialized: string; backup: string | null } {
  const { notes, damaged } = readSavedNotes(raw);
  return {
    serialized: JSON.stringify({ ...notes, [stopId]: note }),
    backup: damaged ? raw : null,
  };
}

export function photoProblem(file: { type: string; size: number }): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "JPG, PNG, WebP 사진만 첨부할 수 있어요.";
  if (file.size > PHOTO_MAX_BYTES) return "사진은 5MB 이하로 골라 주세요.";
  if (file.size === 0) return "빈 파일이에요. 다른 사진을 골라 주세요.";
  return null;
}

// ── 여러 장 (2026-11-13, 오너: "사진첨부도 여러장 할 수 있게") ──────────────────

/** 장소 하나에 붙일 수 있는 사진 수. 브라우저 저장 공간을 생각해 넉넉하지만 끝이 있게. */
export const PHOTOS_PER_PLACE_MAX = 10;

/** IndexedDB 에 저장되는 사진 한 장. */
export interface StoredPhoto {
  id: string;
  blob: Blob;
  /** 첨부한 시각(ISO). 정렬용. */
  at: string;
}

/**
 * 저장된 값 → 사진 목록. 예전(한 장)에는 값이 **Blob 하나**였다 — 그건 첫 장으로 읽는다.
 * 모양이 틀린 항목은 버린다(던지지 않는다).
 */
export function photosFromStored(value: unknown): StoredPhoto[] {
  if (value instanceof Blob) return [{ id: "legacy", blob: value, at: "" }];
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (p): p is StoredPhoto =>
        !!p && typeof p === "object" && typeof (p as StoredPhoto).id === "string" && (p as StoredPhoto).blob instanceof Blob,
    )
    .map((p) => ({ id: p.id, blob: p.blob, at: typeof p.at === "string" ? p.at : "" }))
    .slice(0, PHOTOS_PER_PLACE_MAX);
}

/**
 * 고른 파일들 중 실제로 넣을 것과 못 넣는 이유. 남은 자리만큼만 받고,
 * 형식·크기가 틀린 파일은 빼고 이유를 한 줄로 모은다.
 */
export function planPhotoAdds<T extends { type: string; size: number }>(
  existing: number,
  files: readonly T[],
): { accepted: T[]; problem: string | null } {
  const room = Math.max(0, PHOTOS_PER_PLACE_MAX - existing);
  const valid: T[] = [];
  let invalid = 0;
  let firstIssue: string | null = null;
  for (const f of files) {
    const issue = photoProblem(f);
    if (issue) {
      invalid++;
      firstIssue ??= issue;
    } else valid.push(f);
  }
  const accepted = valid.slice(0, room);
  const overflow = valid.length - accepted.length;
  const parts: string[] = [];
  if (invalid > 0) parts.push(invalid === 1 && files.length === 1 ? (firstIssue as string) : `${invalid}장은 넣지 못했어요(${firstIssue})`);
  if (overflow > 0) parts.push(`사진은 장소마다 ${PHOTOS_PER_PLACE_MAX}장까지예요 — ${overflow}장은 빼고 넣었어요`);
  return { accepted, problem: parts.length ? parts.join(" · ") : null };
}
