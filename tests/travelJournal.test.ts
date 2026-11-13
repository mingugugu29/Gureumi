import { describe, expect, it } from "vitest";
import {
  JOURNAL_COMMENTS_LIMIT,
  JOURNAL_ENTRIES_LIMIT,
  JOURNAL_ENTRY_MAX,
  journalStorageKey,
  parseJournal,
  saveJournal,
  updateJournal,
  withTabLock,
  withComment,
  withEntry,
  type JournalEntry,
} from "@/modules/trip/journal";

const entry: JournalEntry = { id: "1", dayId: "day_1", author: "지민", body: "좋은 여행", at: "2026-11-10T00:00:00Z", comments: [] };
const newEntry = { dayId: "day_1", author: "지민", body: "  한옥마을 산책  ", canWrite: true, id: "2", at: "2026-11-11T00:00:00Z" };
const newComment = { entryId: "1", author: "수아", body: "나도!", id: "c1", at: "2026-11-11T00:00:00Z" };

describe("parseJournal", () => {
  it("loads valid saved entries and rejects malformed local data", () => {
    expect(parseJournal(JSON.stringify([entry]))).toEqual([entry]);
    expect(() => parseJournal('[{"body":"missing fields"}]')).toThrow();
    expect(() => parseJournal("{broken")).toThrow();
    expect(parseJournal(null)).toEqual([]);
  });
});

describe("withEntry", () => {
  it("appends a trimmed entry for writers", () => {
    expect(withEntry([entry], newEntry)).toEqual([
      entry,
      { id: "2", dayId: "day_1", author: "지민", body: "한옥마을 산책", at: newEntry.at, comments: [] },
    ]);
  });

  it("refuses viewers, missing day, blank or too-long text, and a full journal", () => {
    expect(withEntry([], { ...newEntry, canWrite: false })).toBeNull();
    expect(withEntry([], { ...newEntry, dayId: null })).toBeNull();
    expect(withEntry([], { ...newEntry, body: "   " })).toBeNull();
    expect(withEntry([], { ...newEntry, body: "가".repeat(JOURNAL_ENTRY_MAX + 1) })).toBeNull();
    const full = Array.from({ length: JOURNAL_ENTRIES_LIMIT }, (_, i) => ({ ...entry, id: String(i) }));
    expect(withEntry(full, newEntry)).toBeNull();
  });
});

describe("withComment", () => {
  it("adds a comment to the matching entry only", () => {
    const other = { ...entry, id: "9" };
    const next = withComment([entry, other], newComment);
    expect(next?.[0].comments).toEqual([{ id: "c1", author: "수아", body: "나도!", at: newComment.at }]);
    expect(next?.[1]).toBe(other);
  });

  it("refuses blank comments, unknown entries, and a full thread", () => {
    expect(withComment([entry], { ...newComment, body: " " })).toBeNull();
    expect(withComment([entry], { ...newComment, entryId: "nope" })).toBeNull();
    const comments = Array.from({ length: JOURNAL_COMMENTS_LIMIT }, (_, i) => ({ id: String(i), author: "a", body: "b", at: "t" }));
    expect(withComment([{ ...entry, comments }], newComment)).toBeNull();
  });
});

describe("saveJournal", () => {
  it("writes the serialized list and reports success", () => {
    const written: Record<string, string> = {};
    const ok = saveJournal(journalStorageKey("sample"), [entry], () => ({ setItem: (k, v) => void (written[k] = v) }));
    expect(ok).toBe(true);
    expect(parseJournal(written["gurumi:journal:sample"])).toEqual([entry]);
  });

  it("reports failure instead of throwing when the quota is full or storage is blocked", () => {
    const quota = () => ({ setItem: () => { throw new DOMException("full", "QuotaExceededError"); } });
    const blocked = () => { throw new DOMException("denied", "SecurityError"); };
    expect(saveJournal("k", [entry], quota)).toBe(false);
    expect(saveJournal("k", [entry], blocked)).toBe(false);
  });
});

describe("updateJournal", () => {
  function memory(initial: Record<string, string> = {}) {
    const data = { ...initial };
    return { data, storage: () => ({ getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) }) };
  }

  it("builds on the latest stored list, so another tab's entry is not overwritten", () => {
    // 이 탭은 빈 목록을 들고 있지만, 다른 탭이 그사이 entry 를 저장해 두었다
    const { data, storage } = memory({ k: JSON.stringify([entry]) });
    const result = updateJournal("k", (latest) => withEntry(latest, newEntry), storage);
    expect(result.ok).toBe(true);
    expect(parseJournal(data.k).map((e) => e.id)).toEqual(["1", "2"]);
  });

  it("does not overwrite damaged data, and reports rejected or failed saves", () => {
    const damaged = memory({ k: "{broken" });
    expect(updateJournal("k", (l) => withEntry(l, newEntry), damaged.storage)).toEqual({ ok: false, reason: "read" });
    expect(damaged.data.k).toBe("{broken");

    const { storage } = memory();
    expect(updateJournal("k", (l) => withEntry(l, { ...newEntry, canWrite: false }), storage)).toEqual({ ok: false, reason: "rejected" });

    const full = () => ({ getItem: () => null, setItem: () => { throw new DOMException("full", "QuotaExceededError"); } });
    expect(updateJournal("k", (l) => withEntry(l, newEntry), full)).toEqual({ ok: false, reason: "save" });
  });
});

describe("withTabLock", () => {
  it("runs tasks one at a time under the same lock, so the second tab reads the first tab's write", async () => {
    const data: Record<string, string> = {};
    const storage = () => ({ getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) });
    // 가짜 Web Locks — 같은 이름은 앞 작업이 끝난 뒤에 돈다
    let tail: Promise<unknown> = Promise.resolve();
    const locks = {
      request<T>(_name: string, cb: () => T | Promise<T>): Promise<T> {
        const run = tail.then(cb);
        tail = run.catch(() => undefined);
        return run;
      },
    };
    const tabA = withTabLock("k", () => updateJournal("k", (l) => withEntry(l, { ...newEntry, id: "a", body: "A" }), storage), locks);
    const tabB = withTabLock("k", () => updateJournal("k", (l) => withEntry(l, { ...newEntry, id: "b", body: "B" }), storage), locks);
    await Promise.all([tabA, tabB]);
    expect(parseJournal(data.k).map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("still runs the task when Web Locks is unavailable", async () => {
    await expect(withTabLock("k", () => 42, undefined)).resolves.toBe(42);
  });
});

describe("copyJournal", () => {
  it("copies to the new record key and moves entries to the new day ids", async () => {
    const { copyJournal } = await import("@/modules/trip/journal");
    const data: Record<string, string> = { [journalStorageKey("old")]: JSON.stringify([entry]) };
    const storage = () => ({ getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) });
    expect(copyJournal("old", "new", { day_1: "uuid-day-1" }, storage)).toBe(true);
    expect(parseJournal(data[journalStorageKey("new")])).toEqual([{ ...entry, dayId: "uuid-day-1" }]);
    expect(parseJournal(data[journalStorageKey("old")])).toEqual([entry]);
    data[journalStorageKey("taken")] = "[]";
    expect(copyJournal("old", "taken", {}, storage)).toBe(true);
    expect(data[journalStorageKey("taken")]).toBe("[]");
    expect(copyJournal("none", "x", {}, storage)).toBe(true);
    expect(copyJournal("old", "y", {}, () => { throw new DOMException("denied", "SecurityError"); })).toBe(false);
  });
});
