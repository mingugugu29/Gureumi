import { describe, expect, it } from "vitest";
import {
  LOCAL_ONLY_NOTICE,
  applySavedNotes,
  nextSavedNotes,
  noteBackupKey,
  noteStorageKey,
  photoProblem,
  photoStorageKey,
  readSavedNotes,
} from "@/modules/trip/stopNotes";
import { NOTE_MAX_LENGTH } from "@/modules/trip/stopDetail";

describe("local place notes", () => {
  it("reads valid notes, including cleared (null) ones", () => {
    expect(readSavedNotes('{"stop_1":"좋았어요","stop_2":null}')).toEqual({
      notes: { stop_1: "좋았어요", stop_2: null },
      damaged: false,
    });
    expect(readSavedNotes(null)).toEqual({ notes: {}, damaged: false });
  });

  it("keeps readable notes and flags damage instead of throwing", () => {
    expect(readSavedNotes('{"stop_1":42,"stop_2":"한옥마을 산책"}')).toEqual({
      notes: { stop_2: "한옥마을 산책" },
      damaged: true,
    });
    expect(readSavedNotes("{broken")).toEqual({ notes: {}, damaged: true });
    expect(readSavedNotes("[1,2]")).toEqual({ notes: {}, damaged: true });
    expect(readSavedNotes(JSON.stringify({ s: "가".repeat(NOTE_MAX_LENGTH + 1) })).damaged).toBe(true);
  });

  it("applies saved notes only to stops that have a saved entry", () => {
    const stops = [
      { id: "a", note: "원래 메모" },
      { id: "b", note: "그대로" },
      { id: "c", note: null },
    ];
    expect(applySavedNotes(stops, { a: null, c: "새 메모" })).toEqual([
      { id: "a", note: null },
      { id: "b", note: "그대로" },
      { id: "c", note: "새 메모" },
    ]);
  });

  it("merges one edit into the stored notes and returns the damaged original as a backup", () => {
    expect(nextSavedNotes('{"a":"하나"}', "b", "둘")).toEqual({
      serialized: '{"a":"하나","b":"둘"}',
      backup: null,
    });
    expect(nextSavedNotes(null, "a", null)).toEqual({ serialized: '{"a":null}', backup: null });
    expect(nextSavedNotes("{broken", "a", "새로")).toEqual({
      serialized: '{"a":"새로"}',
      backup: "{broken",
    });
  });

  it("keeps storage keys separated per trip and per stop", () => {
    expect(noteStorageKey("sample")).toBe("gurumi:stop-notes:sample");
    expect(noteBackupKey("sample")).not.toBe(noteStorageKey("sample"));
    expect(photoStorageKey("sample", "d1_stop_1")).not.toBe(photoStorageKey("other", "d1_stop_1"));
  });

  it("tells people the data is not shared yet", () => {
    expect(LOCAL_ONLY_NOTICE).toContain("이 브라우저에만");
    expect(LOCAL_ONLY_NOTICE).toContain("공유되지 않아요");
  });
});

describe("local place photos", () => {
  it("accepts only supported photos up to 5MB", () => {
    expect(photoProblem({ type: "image/jpeg", size: 5 * 1024 * 1024 })).toBeNull();
    expect(photoProblem({ type: "image/webp", size: 1 })).toBeNull();
    expect(photoProblem({ type: "image/svg+xml", size: 10 })).toBeTruthy();
    expect(photoProblem({ type: "image/heic", size: 10 })).toBeTruthy();
    expect(photoProblem({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).toBeTruthy();
    expect(photoProblem({ type: "image/png", size: 0 })).toBeTruthy();
  });
});
