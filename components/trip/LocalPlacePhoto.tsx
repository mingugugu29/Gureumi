"use client";

// [여행루트] 장소 상세 시트 — "내 여행 사진" 첨부·교체·삭제. (Supabase 연결 전 임시)
//
// 사진은 **이 브라우저의 IndexedDB 에만** 저장한다. 다른 일행에게 공유되지 않는다.
//   localStorage 가 아니라 IndexedDB 인 이유: 사진(Blob)을 그대로 담을 수 있고 용량 한도가 훨씬 넉넉하다.
//
// 수명 규칙
//   - DB 연결은 모듈에 하나만 열어 두고 재사용한다. 다른 탭이 버전을 올리면(onversionchange) 닫고 다음에 다시 연다.
//   - 화면에 띄운 objectURL 은 바뀌거나 시트가 닫힐 때 반드시 revoke 한다(메모리 누수 방지).
//   - 비동기 작업이 끝났을 때 이미 다른 장소로 바뀌었거나 닫혔으면 화면을 건드리지 않는다.
import { useEffect, useId, useRef, useState } from "react";
import { LOCAL_ONLY_NOTICE, PHOTO_TYPES, photoProblem } from "@/modules/trip/stopNotes";

const DB_NAME = "gurumi-local";
const DB_VERSION = 1;
const STORE = "place-photos";

let dbPromise: Promise<IDBDatabase> | null = null;

function openPhotos(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error); // 일부 사생활 보호 모드는 open 자체가 던진다
      return;
    }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      const forget = () => {
        if (dbPromise === opening) dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        forget();
      };
      db.onclose = forget; // 브라우저가 강제로 닫은 경우(저장 공간 정리 등)
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("blocked"));
  });
  dbPromise = opening;
  opening.catch(() => {
    if (dbPromise === opening) dbPromise = null; // 실패한 연결을 붙잡고 있지 않는다 — 다음 시도에서 다시 연다
  });
  return opening;
}

/** 한 번의 트랜잭션. 요청 결과는 트랜잭션이 **완료(commit)된 뒤** 돌려준다. */
async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openPhotos();
  return new Promise<T>((resolve, reject) => {
    let tx: IDBTransaction;
    let request: IDBRequest<T>;
    try {
      tx = db.transaction(STORE, mode);
      request = action(tx.objectStore(STORE));
    } catch (error) {
      reject(error); // 연결이 닫혔거나 DataCloneError
      return;
    }
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error ?? request.error);
    tx.onabort = () => reject(tx.error ?? new Error("aborted"));
  });
}

/**
 * 여행을 서버에 저장하면 기록 키·방문지 id 가 새 uuid 로 바뀐다. 그전 키의 사진을 새 키로 **복사**한다
 *   (옮기지 않는다 — 실패해도 원래 사진은 남는다). 장마다 따로 시도하고 결과를 세어 돌려준다.
 * `pairs` 는 [옛 사진 키, 새 사진 키] — stopNotes.photoStorageKey 로 만든다.
 */
export async function copyPlacePhotos(pairs: ReadonlyArray<readonly [string, string]>): Promise<{ copied: number; failed: number }> {
  if (typeof indexedDB === "undefined" || pairs.length === 0) return { copied: 0, failed: 0 };
  let copied = 0;
  let failed = 0;
  for (const [from, to] of pairs) {
    if (from === to) continue;
    try {
      const blob = await run<unknown>("readonly", (store) => store.get(from));
      if (!(blob instanceof Blob)) continue;
      await run("readwrite", (store) => store.put(blob, to));
      copied++;
    } catch {
      failed++;
    }
  }
  return { copied, failed };
}

function problemText(error: unknown, fallback: string): string {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return "브라우저 저장 공간이 부족해요. 다른 사진을 지우거나 더 작은 사진을 골라 주세요.";
  }
  return fallback;
}

type Busy = "loading" | "saving" | "removing" | null;

export default function LocalPlacePhoto({ photoKey, canUpload }: { photoKey: string; canUpload: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>("loading");
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const inputId = useId();
  const hintId = useId();

  /** 지금 화면에 걸린 objectURL — 바꿀 때·닫을 때 revoke 한다. */
  const urlRef = useRef<string | null>(null);
  /** 지금 보고 있는 키. 비동기 작업이 끝났을 때 아직 같은 장소인지 확인한다. */
  const keyRef = useRef(photoKey);
  const mountedRef = useRef(true);

  function show(blob: Blob | null) {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = blob ? URL.createObjectURL(blob) : null;
    setUrl(urlRef.current);
  }

  function stillHere(key: string) {
    return mountedRef.current && keyRef.current === key;
  }

  useEffect(() => {
    mountedRef.current = true;
    keyRef.current = photoKey;
    setProblem(null);
    setConfirmRemove(false);
    show(null);
    if (typeof indexedDB === "undefined") {
      setUnsupported(true);
      setBusy(null);
      return;
    }
    setBusy("loading");
    const key = photoKey;
    run<unknown>("readonly", (store) => store.get(key))
      .then((value) => {
        if (!stillHere(key)) return;
        show(value instanceof Blob ? value : null);
      })
      .catch(() => {
        if (stillHere(key)) setProblem("저장된 사진을 읽지 못했어요.");
      })
      .finally(() => {
        if (stillHere(key)) setBusy(null);
      });
    return () => {
      mountedRef.current = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    };
    // show·stillHere 는 ref 만 만지므로 의존성에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey]);

  async function change(file: File | undefined) {
    if (!file || !canUpload || busy) return;
    const issue = photoProblem(file);
    if (issue) {
      setProblem(issue);
      return;
    }
    const key = photoKey;
    setBusy("saving");
    setProblem(null);
    setConfirmRemove(false);
    try {
      await run("readwrite", (store) => store.put(file, key));
      if (stillHere(key)) show(file);
    } catch (error) {
      if (stillHere(key)) setProblem(problemText(error, "사진을 저장하지 못했어요. 다시 시도해 주세요."));
    } finally {
      if (stillHere(key)) setBusy(null);
    }
  }

  async function remove() {
    if (!canUpload || busy) return;
    const key = photoKey;
    setBusy("removing");
    setProblem(null);
    try {
      await run("readwrite", (store) => store.delete(key));
      if (stillHere(key)) show(null);
    } catch (error) {
      if (stillHere(key)) setProblem(problemText(error, "사진을 지우지 못했어요. 다시 시도해 주세요."));
    } finally {
      if (stillHere(key)) {
        setBusy(null);
        setConfirmRemove(false);
      }
    }
  }

  const busyText =
    busy === "loading" ? "사진을 불러오는 중…" : busy === "saving" ? "사진을 저장하는 중…" : busy === "removing" ? "사진을 지우는 중…" : null;

  return (
    <section className="mt-4" aria-busy={busy != null}>
      <h3 className="text-xs font-semibold text-ink">내 여행 사진</h3>
      <p id={hintId} className="mt-1 text-xs text-muted">
        {LOCAL_ONLY_NOTICE}
        {canUpload && " · JPG/PNG/WebP · 최대 5MB"}
      </p>

      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- 브라우저에 저장된 Blob(objectURL)이라 next/image 를 쓸 수 없다
        <img
          src={url}
          alt="이 장소에 내가 첨부한 여행 사진"
          onError={() => setProblem("사진 파일을 열지 못했어요. 다른 사진으로 바꿔 주세요.")}
          className="mt-2 max-h-64 w-full rounded-2xl bg-paper-soft object-contain"
        />
      )}
      {!url && !busy && !canUpload && !unsupported && (
        <p className="mt-2 text-xs text-muted-soft">이 브라우저에 첨부한 사진이 없어요</p>
      )}

      <p role="status" className="mt-1 min-h-4 text-xs text-muted">
        {busyText}
      </p>
      {unsupported && (
        <p role="alert" className="text-xs text-red-600">
          이 브라우저는 사진 저장을 지원하지 않아요.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-xs text-red-600">
          {problem}
        </p>
      )}

      {canUpload && !unsupported && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {/* 진짜 input 은 화면에서 숨기되(sr-only) 키보드 포커스는 받는다 — 라벨이 포커스 링을 대신 그린다 */}
          <label
            htmlFor={inputId}
            className={[
              "rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-ink transition focus-within:ring-2 focus-within:ring-brand-400",
              busy ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-brand-300 hover:text-brand-700",
            ].join(" ")}
          >
            {url ? "사진 바꾸기" : "+ 사진 첨부"}
            <input
              id={inputId}
              type="file"
              accept={PHOTO_TYPES.join(",")}
              aria-describedby={hintId}
              disabled={busy != null}
              onChange={(event) => {
                void change(event.target.files?.[0]);
                event.target.value = ""; // 같은 파일을 다시 골라도 change 가 오게
              }}
              className="sr-only"
            />
          </label>
          {url && !confirmRemove && (
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              disabled={busy != null}
              className="rounded-xl px-3 py-2 text-xs text-muted transition hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              사진 삭제
            </button>
          )}
          {url && confirmRemove && (
            <span className="flex items-center gap-1 text-xs text-muted">
              지울까요?
              <button
                type="button"
                onClick={() => void remove()}
                disabled={busy != null}
                className="rounded-lg px-2 py-1 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                지우기
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                disabled={busy != null}
                className="rounded-lg px-2 py-1 hover:text-ink disabled:opacity-50"
              >
                취소
              </button>
            </span>
          )}
        </div>
      )}
    </section>
  );
}
