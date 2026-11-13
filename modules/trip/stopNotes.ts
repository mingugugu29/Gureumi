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
