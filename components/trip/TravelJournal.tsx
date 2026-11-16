"use client";

import { BookOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Day } from "@/types";
import {
  JOURNAL_ENTRIES_LIMIT,
  JOURNAL_ENTRY_MAX,
  JOURNAL_COMMENTS_LIMIT,
  JOURNAL_COMMENT_MAX,
  journalStorageKey,
  parseJournal,
  updateJournal,
  withTabLock,
  withComment,
  withEntry,
  type JournalEntry,
} from "@/modules/trip/journal";

export interface TravelJournalProps {
  recordKey: string;
  days: readonly Day[];
  selectedDayId: string | null;
  author: string;
  canWrite: boolean;
}

const SAVE_FAILED = "기록을 저장하지 못했어요. 쓴 글은 그대로 두었으니 저장 공간을 확인하고 다시 눌러 주세요.";

export default function TravelJournal({ recordKey, days, selectedDayId, author, canWrite }: TravelJournalProps) {
  const storageKey = journalStorageKey(recordKey);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [comments, setComments] = useState<Record<string, string>>({});
  /** 읽기 실패 — 저장된 기록을 덮어쓰지 않도록 쓰기를 막는다. */
  const [problem, setProblem] = useState<string | null>(null);
  /** 저장 실패 — 쓰기를 막지 않는다. 입력이 남아 있으니 다시 누르면 된다. */
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setEntries(parseJournal(localStorage.getItem(storageKey)));
      setProblem(null);
    } catch {
      setEntries([]);
      setProblem("저장된 기록을 읽지 못했어요. 이 기기의 저장 공간을 확인해 주세요.");
    }
    setSaveError(null);
    setLoadedKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== storageKey) return;
      // event.newValue 가 아니라 **지금 저장소**를 읽는다 — 이벤트는 늦게 올 수 있어서,
      // 그 사이 이 탭이 저장한 최신 목록을 오래된 값으로 되돌릴 수 있다.
      try {
        setEntries(parseJournal(localStorage.getItem(storageKey)));
        setProblem(null);
      } catch {
        setProblem("다른 탭의 기록을 읽지 못했어요. 저장된 기록을 확인해 주세요.");
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey]);

  /** 저장 중에는 같은 탭의 두 번째 저장을 막는다(연속 클릭). */
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);

  /**
   * 탭 잠금을 잡고, 저장소의 최신 기록 위에 변경을 얹어 저장한 뒤, 성공했을 때만 화면을 바꾼다.
   * 화면의 `entries` 가 아니라 저장소를 기준으로 하는 이유: 다른 탭이 그사이 남긴 기록을 덮어쓰지 않으려고.
   */
  async function commit(build: (latest: JournalEntry[]) => JournalEntry[] | null): Promise<boolean> {
    if (problem || loadedKey !== storageKey || savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    try {
      const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
      const result = await withTabLock(storageKey, () => updateJournal(storageKey, build, () => window.localStorage), locks);
      if (result.ok) {
        setSaveError(null);
        setEntries(result.entries);
        return true;
      }
      if (result.reason === "save") setSaveError(SAVE_FAILED);
      if (result.reason === "read") setProblem("저장된 기록을 읽지 못했어요. 이 기기의 저장 공간을 확인해 주세요.");
      return false;
    } catch {
      setSaveError(SAVE_FAILED);
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function addEntry() {
    const input = { dayId: selectedDayId, author, body, canWrite, id: crypto.randomUUID(), at: new Date().toISOString() };
    // 잠금을 기다리는 동안 고쳐 쓴 글은 지우지 않는다 — 누른 그 글이 아직 그대로일 때만 비운다
    if (await commit((latest) => withEntry(latest, input))) setBody((current) => (current === input.body ? "" : current));
  }

  async function addComment(entryId: string) {
    const input = { entryId, author, body: comments[entryId] ?? "", id: crypto.randomUUID(), at: new Date().toISOString() };
    if (await commit((latest) => withComment(latest, input))) {
      setComments((current) => (current[entryId] === input.body ? { ...current, [entryId]: "" } : current));
    }
  }

  const visible = entries.filter((entry) => !selectedDayId || entry.dayId === selectedDayId);

  return (
    <section className="glass-card mt-5 p-4">
      <h2 className="text-base font-semibold text-ink"><BookOpen aria-hidden size={16} strokeWidth={1.75} className="mr-1.5 inline align-[-3px]" />여행 기록 · 이 브라우저에 저장</h2>
      <p className="mt-1 text-xs text-muted">일행 간 공유는 저장소 연결 후 사용할 수 있어요. 보기 전용 일행도 댓글을 남길 수 있어요.</p>
      {(problem ?? saveError) && <p role="alert" className="mt-2 text-xs text-amber-700">{problem ?? saveError}</p>}
      {selectedDayId && canWrite && loadedKey === storageKey && !problem && (
        <div className="mt-4">
          <label htmlFor="journal-entry" className="text-xs font-medium text-muted">{days.find((day) => day.id === selectedDayId)?.dayIndex}일차 기록</label>
          <p className="mt-1 text-xs text-muted">이 기기에서만 다시 볼 수 있어요.</p>
          <textarea id="journal-entry" value={body} onChange={(event) => setBody(event.target.value)} maxLength={JOURNAL_ENTRY_MAX} rows={3} placeholder="오늘 기억하고 싶은 순간을 적어 주세요" className="mt-1 w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink" />
          <button type="button" onClick={() => void addEntry()} disabled={saving || !body.trim() || entries.length >= JOURNAL_ENTRIES_LIMIT} className="mt-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper disabled:opacity-50">기록 남기기</button>
          {entries.length >= JOURNAL_ENTRIES_LIMIT && <p className="mt-1 text-xs text-muted">이 브라우저에는 기록을 최대 100개까지 보관할 수 있어요.</p>}
        </div>
      )}
      {!selectedDayId && <p className="mt-3 text-xs text-muted">기록하려면 Day를 선택해 주세요.</p>}
      <ul className="mt-4 space-y-3">
        {visible.map((entry) => (
          <li key={entry.id} className="rounded-xl bg-paper-soft p-3">
            <p className="text-xs font-semibold text-muted">Day{days.find((day) => day.id === entry.dayId)?.dayIndex} · {entry.author} · {new Date(entry.at).toLocaleDateString("ko-KR")}</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">{entry.body}</p>
            {entry.comments.length > 0 && <ul className="mt-3 space-y-1 border-t border-line pt-2">
              {entry.comments.map((comment) => <li key={comment.id} className="text-xs text-ink"><strong>{comment.author}</strong> · {comment.body}</li>)}
            </ul>}
            <div className="mt-2 flex gap-2">
              <input aria-label={`${entry.author}의 기록에 댓글`} value={comments[entry.id] ?? ""} onChange={(event) => setComments((current) => ({ ...current, [entry.id]: event.target.value }))} disabled={Boolean(problem) || entry.comments.length >= JOURNAL_COMMENTS_LIMIT} maxLength={JOURNAL_COMMENT_MAX} placeholder={entry.comments.length >= JOURNAL_COMMENTS_LIMIT ? "댓글은 최대 20개예요" : "댓글 남기기"} className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink" />
              <button type="button" onClick={() => void addComment(entry.id)} disabled={saving || Boolean(problem) || entry.comments.length >= JOURNAL_COMMENTS_LIMIT || !(comments[entry.id] ?? "").trim()} className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink disabled:opacity-50">등록</button>
            </div>
          </li>
        ))}
      </ul>
      {loadedKey === storageKey && visible.length === 0 && <p className="mt-3 text-xs text-muted">아직 남긴 기록이 없어요.</p>}
    </section>
  );
}
