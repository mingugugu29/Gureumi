"use client";

// [여행루트] 장소 상세 시트 — "내 여행 사진" 여러 장 첨부·삭제. (Supabase 연결 전 임시)
//
// 2026-11-13: 한 장 → **여러 장**(장소마다 최대 10장, 한 번에 여러 장 고르기). 저장 값이 Blob 하나에서
//   사진 배열로 바뀌었고, 예전에 넣어 둔 한 장은 첫 장으로 그대로 읽힌다(stopNotes.photosFromStored).
//
// 사진은 **이 브라우저의 IndexedDB 에만** 저장한다. 다른 일행에게 공유되지 않는다.
//   localStorage 가 아니라 IndexedDB 인 이유: 사진(Blob)을 그대로 담을 수 있고 용량 한도가 훨씬 넉넉하다.
//
// 수명 규칙
//   - DB 연결은 모듈에 하나만 열어 두고 재사용한다. 다른 탭이 버전을 올리면(onversionchange) 닫고 다음에 다시 연다.
//   - 화면에 띄운 objectURL 은 바뀌거나 시트가 닫힐 때 반드시 revoke 한다(메모리 누수 방지).
//   - 비동기 작업이 끝났을 때 이미 다른 장소로 바뀌었거나 닫혔으면 화면을 건드리지 않는다.
//   - 넣기·지우기는 **한 트랜잭션 안에서 읽고 고쳐 쓴다** — 다른 탭이 그사이 넣은 사진을 덮어쓰지 않는다.
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  LOCAL_ONLY_NOTICE,
  PHOTOS_PER_PLACE_MAX,
  PHOTO_TYPES,
  photosFromStored,
  planPhotoAdds,
  type StoredPhoto,
} from "@/modules/trip/stopNotes";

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
 * 읽고-고치고-쓰기를 **한 트랜잭션 안에서**. 돌려주는 건 저장이 끝난 뒤의 목록.
 * 목록이 비면 키를 지운다(빈 배열을 남기지 않는다).
 */
async function updatePhotos(key: string, change: (current: StoredPhoto[]) => StoredPhoto[]): Promise<StoredPhoto[]> {
  const db = await openPhotos();
  return new Promise<StoredPhoto[]>((resolve, reject) => {
    let next: StoredPhoto[] = [];
    let tx: IDBTransaction;
    try {
      tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const read = store.get(key);
      read.onsuccess = () => {
        try {
          next = change(photosFromStored(read.result));
          if (next.length === 0) store.delete(key);
          else store.put(next, key);
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(next);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("aborted"));
  });
}

/**
 * 여행을 서버에 저장하면 기록 키·방문지 id 가 새 uuid 로 바뀐다. 그전 키의 사진을 새 키로 **복사**한다
 *   (옮기지 않는다 — 실패해도 원래 사진은 남는다). 장소마다 따로 시도하고 결과를 세어 돌려준다.
 * `pairs` 는 [옛 사진 키, 새 사진 키] — stopNotes.photoStorageKey 로 만든다.
 * 값은 한 장(예전 Blob)이든 여러 장(배열)이든 **그대로** 옮긴다.
 */
export async function copyPlacePhotos(pairs: ReadonlyArray<readonly [string, string]>): Promise<{ copied: number; failed: number }> {
  if (typeof indexedDB === "undefined" || pairs.length === 0) return { copied: 0, failed: 0 };
  let copied = 0;
  let failed = 0;
  for (const [from, to] of pairs) {
    if (from === to) continue;
    try {
      const value = await run<unknown>("readonly", (store) => store.get(from));
      if (photosFromStored(value).length === 0) continue;
      await run("readwrite", (store) => store.put(value, to));
      copied++;
    } catch {
      failed++;
    }
  }
  return { copied, failed };
}

/**
 * 한 여행(recordKey)의 사진을 모두 지운다 — 마이페이지에서 폰 여행을 지울 때(Codex 결과 검증: 사진이 남았다).
 * 키 모양이 `<recordKey>:<stopId>` 라 범위 하나로 지운다. 실패해도 여행 삭제는 이미 끝났다 — 조용히 넘어간다.
 */
export async function deletePlacePhotosFor(recordKey: string): Promise<void> {
  if (typeof indexedDB === "undefined" || !recordKey) return;
  try {
    await run("readwrite", (store) => store.delete(IDBKeyRange.bound(`${recordKey}:`, `${recordKey}:\uffff`)));
  } catch {
    /* 사진 저장소가 막힌 브라우저 */
  }
}

function problemText(error: unknown, fallback: string): string {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return "브라우저 저장 공간이 부족해요. 다른 사진을 지우거나 더 작은 사진을 골라 주세요.";
  }
  return fallback;
}

type Busy = "loading" | "saving" | "removing" | null;

/** 화면에 띄운 사진 한 장. */
interface Shown {
  id: string;
  url: string;
}

export default function LocalPlacePhoto({ photoKey, canUpload }: { photoKey: string; canUpload: boolean }) {
  const [photos, setPhotos] = useState<Shown[]>([]);
  const [busy, setBusy] = useState<Busy>("loading");
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const inputId = useId();
  const hintId = useId();

  /** 지금 화면에 걸린 objectURL 들 — 바꿀 때·닫을 때 revoke 한다. */
  const urlsRef = useRef<string[]>([]);
  /** 지금 보고 있는 키. 비동기 작업이 끝났을 때 아직 같은 장소인지 확인한다. */
  const keyRef = useRef(photoKey);
  const mountedRef = useRef(true);

  function revokeAll() {
    for (const u of urlsRef.current) URL.revokeObjectURL(u);
    urlsRef.current = [];
  }

  function show(list: StoredPhoto[]) {
    revokeAll();
    const shown = list.map((p) => ({ id: p.id, url: URL.createObjectURL(p.blob) }));
    urlsRef.current = shown.map((s) => s.url);
    setPhotos(shown);
  }

  function stillHere(key: string) {
    return mountedRef.current && keyRef.current === key;
  }

  useEffect(() => {
    mountedRef.current = true;
    keyRef.current = photoKey;
    setProblem(null);
    setConfirmId(null);
    setOpenId(null);
    show([]);
    if (typeof indexedDB === "undefined") {
      setUnsupported(true);
      setBusy(null);
      return;
    }
    setBusy("loading");
    const key = photoKey;
    run<unknown>("readonly", (store) => store.get(key))
      .then((value) => {
        if (stillHere(key)) show(photosFromStored(value));
      })
      .catch(() => {
        if (stillHere(key)) setProblem("저장된 사진을 읽지 못했어요.");
      })
      .finally(() => {
        if (stillHere(key)) setBusy(null);
      });
    return () => {
      mountedRef.current = false;
      revokeAll();
    };
    // show·stillHere 는 ref 만 만지므로 의존성에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey]);

  async function add(files: File[]) {
    if (files.length === 0 || !canUpload || busy) return;
    const key = photoKey;
    setBusy("saving");
    setProblem(null);
    setConfirmId(null);
    let notice: string | null = null;
    try {
      const saved = await updatePhotos(key, (current) => {
        // 남은 자리는 **저장소의 최신 목록** 기준으로 센다(다른 탭에서 넣은 사진 포함)
        const plan = planPhotoAdds(current.length, files);
        notice = plan.problem;
        const at = new Date().toISOString();
        return [...current, ...plan.accepted.map((blob) => ({ id: crypto.randomUUID(), blob, at }))];
      });
      if (stillHere(key)) {
        show(saved);
        setProblem(notice);
      }
    } catch (error) {
      if (stillHere(key)) setProblem(problemText(error, "사진을 저장하지 못했어요. 다시 시도해 주세요."));
    } finally {
      if (stillHere(key)) setBusy(null);
    }
  }

  async function remove(id: string) {
    if (!canUpload || busy) return;
    const key = photoKey;
    setBusy("removing");
    setProblem(null);
    try {
      const saved = await updatePhotos(key, (current) => current.filter((p) => p.id !== id));
      if (stillHere(key)) {
        show(saved);
        setOpenId((current) => (current === id ? null : current));
      }
    } catch (error) {
      if (stillHere(key)) setProblem(problemText(error, "사진을 지우지 못했어요. 다시 시도해 주세요."));
    } finally {
      if (stillHere(key)) {
        setBusy(null);
        setConfirmId(null);
      }
    }
  }

  const busyText =
    busy === "loading" ? "사진을 불러오는 중…" : busy === "saving" ? "사진을 저장하는 중…" : busy === "removing" ? "사진을 지우는 중…" : null;
  const full = photos.length >= PHOTOS_PER_PLACE_MAX;
  const openIndex = photos.findIndex((p) => p.id === openId);
  const opened = openIndex >= 0 ? photos[openIndex] : null;

  return (
    <section className="mt-4" aria-busy={busy != null}>
      <h3 className="text-xs font-semibold text-ink">
        내 여행 사진{photos.length > 0 ? ` ${photos.length}/${PHOTOS_PER_PLACE_MAX}` : ""}
      </h3>
      <p id={hintId} className="mt-1 text-xs text-muted">
        {LOCAL_ONLY_NOTICE}
        {canUpload && " · JPG/PNG/WebP · 한 장 최대 5MB · 여러 장을 한 번에 고를 수 있어요"}
      </p>

      {opened && (
        // eslint-disable-next-line @next/next/no-img-element -- 브라우저에 저장된 Blob(objectURL)이라 next/image 를 쓸 수 없다
        <img
          src={opened.url}
          alt={`내가 첨부한 여행 사진 ${openIndex + 1}번째`}
          onClick={() => setOpenId(null)}
          className="mt-2 max-h-72 w-full cursor-zoom-out rounded-2xl bg-paper-soft object-contain"
        />
      )}

      {photos.length > 0 && (
        <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} className="relative">
              <button
                type="button"
                onClick={() => setOpenId(openId === p.id ? null : p.id)}
                aria-pressed={openId === p.id}
                aria-label={`사진 ${i + 1}번째 크게 보기`}
                className={`block w-full overflow-hidden rounded-xl ring-brand-400 ${openId === p.id ? "ring-2" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- objectURL 이라 next/image 를 쓸 수 없다 */}
                <img
                  src={p.url}
                  alt=""
                  onError={() => setProblem("열지 못한 사진이 있어요. 지우고 다시 첨부해 주세요.")}
                  className="aspect-square w-full bg-paper-soft object-cover"
                />
              </button>
              {canUpload &&
                (confirmId === p.id ? (
                  <span className="absolute inset-x-1 bottom-1 flex justify-center gap-2 rounded-lg bg-surface/95 p-1 text-[11px] shadow-soft">
                    <button type="button" onClick={() => void remove(p.id)} disabled={busy != null} className="font-semibold text-red-600 disabled:opacity-50">
                      지우기
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} disabled={busy != null} className="text-muted disabled:opacity-50">
                      취소
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(p.id)}
                    disabled={busy != null}
                    aria-label={`사진 ${i + 1}번째 지우기`}
                    className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/55 text-xs text-white disabled:opacity-50"
                  >
                    <X aria-hidden size={18} strokeWidth={1.75} />
                  </button>
                ))}
            </li>
          ))}
        </ul>
      )}
      {photos.length === 0 && !busy && !canUpload && !unsupported && (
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
              busy || full ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-brand-300 hover:text-brand-700",
            ].join(" ")}
          >
            {full ? `사진은 ${PHOTOS_PER_PLACE_MAX}장까지예요` : photos.length > 0 ? "+ 사진 더 첨부" : "+ 사진 첨부"}
            <input
              id={inputId}
              type="file"
              multiple
              accept={PHOTO_TYPES.join(",")}
              aria-describedby={hintId}
              disabled={busy != null || full}
              onChange={(event) => {
                void add(Array.from(event.target.files ?? []));
                event.target.value = ""; // 같은 파일을 다시 골라도 change 가 오게
              }}
              className="sr-only"
            />
          </label>
        </div>
      )}
    </section>
  );
}
