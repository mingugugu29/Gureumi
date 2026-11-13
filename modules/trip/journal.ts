// [여행루트] 여행 기록(일차별 글 + 댓글)의 **브라우저 로컬 저장** 규칙. (Supabase 연결 전 임시)
// 순수함수 — 단위 테스트 대상. 저장소는 인자로 받아서, 테스트에서 실패하는 저장소를 끼울 수 있다.
//
// 🔑 저장은 **화면을 바꾸기 전에** 한다. 먼저 화면을 바꾸고 나중에 저장하면, 저장이 실패했을 때
//    글이 화면에만 남았다가 새로고침하면 사라진다 — 그런데 입력란은 이미 비워져 있다.
import { z } from "zod";

export const JOURNAL_ENTRY_MAX = 1000;
export const JOURNAL_COMMENT_MAX = 300;
export const JOURNAL_ENTRIES_LIMIT = 100;
export const JOURNAL_COMMENTS_LIMIT = 20;

const commentSchema = z.object({
  id: z.string(),
  author: z.string().max(100),
  body: z.string().max(JOURNAL_COMMENT_MAX),
  at: z.string(),
});
const entrySchema = z.object({
  id: z.string(),
  dayId: z.string(),
  author: z.string().max(100),
  body: z.string().max(JOURNAL_ENTRY_MAX),
  at: z.string(),
  comments: z.array(commentSchema).max(JOURNAL_COMMENTS_LIMIT),
});
export type JournalEntry = z.infer<typeof entrySchema>;

export function journalStorageKey(recordKey: string): string {
  return `gurumi:journal:${recordKey}`;
}

/** localStorage 원문 → 기록 목록. 형식이 틀리면 던진다(부르는 쪽이 "읽지 못했어요"를 띄운다). */
export function parseJournal(raw: string | null): JournalEntry[] {
  return raw ? z.array(entrySchema).max(JOURNAL_ENTRIES_LIMIT).parse(JSON.parse(raw)) : [];
}

export interface NewEntry {
  dayId: string | null;
  author: string;
  body: string;
  canWrite: boolean;
  id: string;
  at: string;
}

/** 새 기록을 붙인 목록. 붙일 수 없으면(권한·빈 글·길이·개수) null. */
export function withEntry(entries: readonly JournalEntry[], input: NewEntry): JournalEntry[] | null {
  const body = input.body.trim();
  if (!input.canWrite || !input.dayId || !body) return null;
  if (body.length > JOURNAL_ENTRY_MAX || entries.length >= JOURNAL_ENTRIES_LIMIT) return null;
  return [
    ...entries,
    { id: input.id, dayId: input.dayId, author: input.author, body, at: input.at, comments: [] },
  ];
}

export interface NewComment {
  entryId: string;
  author: string;
  body: string;
  id: string;
  at: string;
}

/** 댓글을 붙인 목록. 붙일 수 없으면(빈 글·길이·개수·없는 기록) null. 보기 전용 일행도 댓글은 단다. */
export function withComment(entries: readonly JournalEntry[], input: NewComment): JournalEntry[] | null {
  const body = input.body.trim();
  const target = entries.find((entry) => entry.id === input.entryId);
  if (!target || !body || body.length > JOURNAL_COMMENT_MAX) return null;
  if (target.comments.length >= JOURNAL_COMMENTS_LIMIT) return null;
  return entries.map((entry) =>
    entry.id === input.entryId
      ? { ...entry, comments: [...entry.comments, { id: input.id, author: input.author, body, at: input.at }] }
      : entry,
  );
}

export type JournalUpdate =
  | { ok: true; entries: JournalEntry[] }
  | { ok: false; reason: "read" | "rejected" | "save" };

/**
 * 저장소의 **최신 원문을 다시 읽고** 그 위에 변경을 얹어 저장한다.
 * 화면이 들고 있는 목록에 얹으면, 다른 탭이 그사이 남긴 기록을 마지막 저장이 덮어쓴다
 *   (storage 이벤트가 오기 전에 누른 경우도 같다). 읽기·얹기·쓰기는 한 동기 흐름이라 끼어들 틈이 없다.
 * - read: 최신 원문이 깨져 있다 → 덮어쓰지 않는다
 * - rejected: `build` 가 null(권한·빈 글·한도)
 * - save: 쓰기 실패(용량 초과·접근 차단)
 */
export function updateJournal(
  key: string,
  build: (latest: JournalEntry[]) => JournalEntry[] | null,
  storage: () => Pick<Storage, "getItem" | "setItem">,
): JournalUpdate {
  let latest: JournalEntry[];
  try {
    latest = parseJournal(storage().getItem(key));
  } catch {
    return { ok: false, reason: "read" };
  }
  const next = build(latest);
  if (!next) return { ok: false, reason: "rejected" };
  if (!saveJournal(key, next, storage)) return { ok: false, reason: "save" };
  return { ok: true, entries: next };
}

/** Web Locks 중 여기서 쓰는 부분만. 테스트에서 가짜를 끼운다. */
export interface TabLocks {
  request<T>(name: string, callback: () => T | Promise<T>): Promise<T>;
}

/**
 * 같은 이름의 잠금을 잡고 `task` 를 돌린다 — **탭 사이**에서도 한 번에 하나만 돈다.
 * `updateJournal` 의 읽기·얹기·쓰기는 한 탭 안에서는 끼어들 틈이 없지만, 두 탭이 거의 동시에
 *   읽으면 나중에 쓴 쪽이 앞선 글을 지운다. 잠금으로 줄을 세우면 뒤 탭은 앞 탭이 쓴 걸 읽고 시작한다.
 * Web Locks 가 없는 브라우저(아주 오래된 것)에서는 잠금 없이 그냥 돈다 — 그때만 경합이 남는다.
 */
export async function withTabLock<T>(name: string, task: () => T, locks: TabLocks | undefined): Promise<T> {
  return locks ? locks.request(name, task) : task();
}

/**
 * 목록을 저장한다. 성공하면 true.
 * `storage` 는 함수로 받는다 — 사생활 보호 모드는 `localStorage` 에 **접근만 해도** 던지기 때문에
 *   접근까지 try 안에 넣어야 한다.
 */
export function saveJournal(
  key: string,
  entries: readonly JournalEntry[],
  storage: () => Pick<Storage, "setItem">,
): boolean {
  try {
    storage().setItem(key, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

/**
 * 여행을 서버에 처음 저장하면 기록 키와 Day id 가 새 uuid 로 바뀐다. 그전 키의 여행 기록을 새 키로
 *   **복사**하면서 각 기록의 dayId 도 새 id 로 바꾼다(안 바꾸면 기록이 어느 Day 에도 안 보인다).
 * 새 키에 이미 무언가 있으면 건드리지 않는다. 성공(복사했거나 복사할 게 없음)이면 true.
 */
export function copyJournal(
  fromRecordKey: string,
  toRecordKey: string,
  dayIds: Record<string, string>,
  storage: () => Pick<Storage, "getItem" | "setItem">,
): boolean {
  try {
    const store = storage();
    const raw = store.getItem(journalStorageKey(fromRecordKey));
    if (raw == null || fromRecordKey === toRecordKey) return true;
    if (store.getItem(journalStorageKey(toRecordKey)) != null) return true;
    const moved = parseJournal(raw).map((entry) => ({ ...entry, dayId: dayIds[entry.dayId] ?? entry.dayId }));
    store.setItem(journalStorageKey(toRecordKey), JSON.stringify(moved));
    return true;
  } catch {
    return false;
  }
}
