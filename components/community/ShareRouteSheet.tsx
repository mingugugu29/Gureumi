"use client";

// [커뮤니티] 내 여행 루트를 사진과 함께 올리기. (2026-11-17 오너: "루트를 올릴 때 사진도 같이")
//
// 흐름: 사진을 고르면 바로 줄여서(resizePhoto) 한 장씩 서버에 올린다 → 글 올리기에는 사진 **경로만** 보낸다.
//   루트는 **지금 화면의 루트**를 그대로 보낸다(2026-11-17 오너: 저장 말고 바로 올리기). 올린 뒤 여행을 고쳐도 글은 그대로.
//   예시·샘플 장소(가짜 가게)는 빼고 올린다 — 몇 곳 뺐는지 시트에 적는다.
// 올리지 않고 닫으면 올려 둔 사진을 지운다(서버도 6시간 뒤 정리하지만, 바로 치우는 게 깔끔하다).
// 시트는 다른 시트들과 같은 이유로 PageShell 밖에 둔다(position:fixed).
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, MapPin, TriangleAlert, X } from "lucide-react";
import {
  BODY_MAX,
  checkPost,
  PHOTOS_MAX,
  REGION_MAX,
  THEMES_MAX,
  TITLE_MAX,
} from "@/modules/community/post";
import { resizePhoto } from "@/modules/community/resizePhoto";
import { COMMUNITY_THEMES, type CommunityTheme } from "@/modules/community/sampleRoutes";
import type { SharedStopPayload } from "@/modules/community/post";

interface PhotoSlot {
  key: string;
  preview: string;
  state: "uploading" | "done" | "error";
  path?: string;
  error?: string;
}

export interface ShareRouteSheetProps {
  defaultTitle: string;
  /** 올릴 루트(routeForShare) — Day 별 장소 + 미리보기 이름 + 뺀 가짜 장소 수 */
  route: { days: SharedStopPayload[][]; names: string[][]; skipped: number };
  authorName: string;
  onPosted: () => void;
  onClose: () => void;
  /** 시트를 열기 전에 고른 사진(피드의 "사진 추가") — 열리자마자 올리기 시작한다. */
  initialFiles?: File[];
}

async function errorOf(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error ?? fallback;
  } catch {
    return fallback;
  }
}

export default function ShareRouteSheet({
  defaultTitle,
  route,
  authorName,
  onPosted,
  onClose,
  initialFiles,
}: ShareRouteSheetProps) {
  const [title, setTitle] = useState(defaultTitle.slice(0, TITLE_MAX));
  const [region, setRegion] = useState("");
  const [themes, setThemes] = useState<CommunityTheme[]>([]);
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<PhotoSlot[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const posted = useRef(false);
  /** 시트가 닫혔는가 — 닫힌 뒤 끝난 업로드는 정리 목록에 없으니 그 자리에서 지운다(Codex 결과 검증). */
  const closed = useRef(false);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  // 닫을 때: 미리보기 URL 풀기 + 올리지 않았으면 올려 둔 사진 지우기
  useEffect(() => {
    closed.current = false; // 개발 모드의 가짜 언마운트 뒤 다시 붙을 때
    return () => {
      closed.current = true;
      for (const p of photosRef.current) {
        URL.revokeObjectURL(p.preview);
        if (!posted.current && p.path) {
          void fetch(`/api/community/photos?path=${encodeURIComponent(p.path)}`, { method: "DELETE", keepalive: true });
        }
      }
    };
  }, []);

  const patch = (key: string, next: Partial<PhotoSlot>) =>
    setPhotos((list) => list.map((p) => (p.key === key ? { ...p, ...next } : p)));

  // 피드에서 먼저 고른 사진 — 한 번만 올린다(개발 모드에서 effect 가 두 번 돌아도)
  const startedInitial = useRef(false);
  useEffect(() => {
    if (startedInitial.current || !initialFiles || initialFiles.length === 0) return;
    startedInitial.current = true;
    void addFiles(initialFiles);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 열 때 한 번
  }, []);

  async function addFiles(files: FileList | File[] | null) {
    if (!files) return;
    const room = PHOTOS_MAX - photosRef.current.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) setProblem(`사진은 ${PHOTOS_MAX}장까지예요`);
    const slots = picked.map((f) => ({
      file: f,
      slot: { key: crypto.randomUUID(), preview: URL.createObjectURL(f), state: "uploading" as const },
    }));
    setPhotos((list) => [...list, ...slots.map((s) => s.slot)]);
    // 한 장씩 차례로 — 동시에 올리면 서버 분당 상한에 빨리 닿고, 폰 메모리도 버겁다
    for (const { file, slot } of slots) {
      try {
        const blob = await resizePhoto(file);
        const form = new FormData();
        form.append("file", blob, "photo.jpg");
        const res = await fetch("/api/community/photos", { method: "POST", body: form });
        if (!res.ok) {
          patch(slot.key, { state: "error", error: await errorOf(res, "못 올렸어요") });
          continue;
        }
        const data = (await res.json()) as { path: string };
        if (posted.current) {
          // 글은 이미 올라갔다(이 사진 없이) — 붙지 않을 사진이니 지운다
          void fetch(`/api/community/photos?path=${encodeURIComponent(data.path)}`, { method: "DELETE" });
          continue;
        }
        // 기다리는 사이 사진을 뺐거나 시트를 닫았으면 서버에서도 지운다
        if (closed.current || !photosRef.current.some((p) => p.key === slot.key)) {
          void fetch(`/api/community/photos?path=${encodeURIComponent(data.path)}`, { method: "DELETE" });
          continue;
        }
        patch(slot.key, { state: "done", path: data.path });
      } catch (e) {
        patch(slot.key, { state: "error", error: e instanceof Error ? e.message : "못 올렸어요" });
      }
    }
  }

  function removePhoto(key: string) {
    // 올리는 중에는 못 뺀다 — 서버가 지금 이 사진을 글에 붙이는 중일 수 있다
    if (busy) return;
    const p = photosRef.current.find((x) => x.key === key);
    if (!p) return;
    URL.revokeObjectURL(p.preview);
    if (p.path) void fetch(`/api/community/photos?path=${encodeURIComponent(p.path)}`, { method: "DELETE" });
    setPhotos((list) => list.filter((x) => x.key !== key));
  }

  const uploading = photos.some((p) => p.state === "uploading");
  const check = checkPost({ title, region, themes, body, authorName });
  const stopCount = route.days.reduce((n, d) => n + d.length, 0);
  const canSubmit = !busy && !uploading && agreed && stopCount > 0 && !("error" in check);

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch("/api/community/routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          days: route.days,
          title,
          region,
          themes,
          body,
          authorName,
          // 실패한 사진은 빼고 올린다
          photos: photos.filter((p) => p.state === "done" && p.path).map((p) => p.path),
        }),
      });
      if (!res.ok) {
        setProblem(await errorOf(res, "올리지 못했어요. 잠시 뒤 다시 해 주세요"));
        return;
      }
      posted.current = true;
      onPosted();
    } catch {
      setProblem("연결이 안 돼 올리지 못했어요");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm lg:items-center"
      onClick={busy ? undefined : onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92svh] w-full overflow-y-auto rounded-t-3xl glass-sheet p-5 pb-safe lg:max-w-lg lg:rounded-3xl lg:pb-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="share-title" className="text-lg font-semibold text-ink">
              커뮤니티에 올리기
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              지금 루트가 그대로 올라가요 · 누구나 볼 수 있어요
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="닫기"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-paper-soft"
          >
            <X aria-hidden size={18} strokeWidth={1.75} />
          </button>
        </div>

        {/* 루트 미리보기 */}
        <div className="glass-card mt-4 p-3">
          <p className="text-xs font-semibold text-muted">
            루트 · Day {route.names.length}개 · {stopCount}곳
          </p>
          <div className="mt-2 space-y-1.5">
            {route.names.map((names, i) => (
              <p key={i} className="text-xs leading-relaxed text-ink-soft">
                {route.names.length > 1 && <span className="mr-1 font-semibold text-muted">Day{i + 1}</span>}
                {names.length > 0 ? names.join(" → ") : <span className="text-muted-soft">비어 있음</span>}
              </p>
            ))}
          </div>
          {route.skipped > 0 && (
            <p className="mt-2 text-[11px] text-muted-soft">
              예시·샘플 장소 {route.skipped}곳은 실제 가게가 아니라서 빼고 올려요
            </p>
          )}
          {stopCount === 0 && (
            <p className="mt-2 text-xs text-status-down">
              올릴 수 있는 장소가 없어요. 검색이나 추천으로 실제 장소를 담아 주세요
            </p>
          )}
        </div>

        {/* 사진 */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">사진</span>
            <span className="text-xs tabular-nums text-muted">
              {photos.length}/{PHOTOS_MAX}
            </span>
          </div>
          <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
            {photos.map((p) => (
              <div key={p.key} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-paper-soft">
                {/* eslint-disable-next-line @next/next/no-img-element -- 내 기기의 미리보기(blob:) */}
                <img src={p.preview} alt="" className="h-full w-full object-cover" />
                {p.state === "uploading" && (
                  <span className="absolute inset-0 grid place-items-center bg-black/35 text-white">
                    <Loader2 aria-label="올리는 중" size={20} className="animate-spin" />
                  </span>
                )}
                {p.state === "error" && (
                  <span
                    title={p.error}
                    className="absolute inset-x-0 bottom-0 bg-black/60 px-1 py-0.5 text-center text-[10px] text-white"
                  >
                    {p.error ?? "실패"}
                  </span>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removePhoto(p.key)}
                  aria-label="사진 빼기"
                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/55 text-white"
                >
                  <X aria-hidden size={12} strokeWidth={2} />
                </button>
              </div>
            ))}
            {photos.length < PHOTOS_MAX && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="grid h-24 w-24 shrink-0 place-items-center rounded-2xl border border-dashed border-line text-muted transition hover:bg-paper-soft"
              >
                <span className="flex flex-col items-center gap-1 text-xs">
                  <ImagePlus aria-hidden size={20} strokeWidth={1.5} />
                  사진 추가
                </span>
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <p className="mt-1.5 text-[11px] text-muted-soft">사진 속 위치 정보는 지우고 줄여서 올려요</p>
        </div>

        {/* 글 */}
        <label className="mt-4 block">
          <span className="text-sm font-semibold text-ink">제목</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={TITLE_MAX}
            className="glass-card mt-1.5 w-full px-3 py-2.5 text-sm text-ink outline-none"
          />
        </label>
        <label className="mt-3 block">
          <span className="flex items-center gap-1 text-sm font-semibold text-ink">
            <MapPin aria-hidden size={14} strokeWidth={1.75} /> 지역
          </span>
          <input
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            maxLength={REGION_MAX}
            placeholder="예: 전주"
            className="glass-card mt-1.5 w-full px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted-soft"
          />
        </label>
        <div className="mt-3">
          <span className="text-sm font-semibold text-ink">테마</span>
          <span className="ml-1 text-xs text-muted">최대 {THEMES_MAX}개</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {COMMUNITY_THEMES.map((t) => {
              const on = themes.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && themes.length >= THEMES_MAX}
                  onClick={() => setThemes(on ? themes.filter((x) => x !== t) : [...themes, t])}
                  className={[
                    "rounded-full border px-2.5 py-1 text-xs transition disabled:opacity-40",
                    on ? "border-ink bg-ink font-medium text-paper" : "border-line bg-surface text-ink",
                  ].join(" ")}
                >
                  #{t}
                </button>
              );
            })}
          </div>
        </div>
        <label className="mt-3 block">
          <span className="text-sm font-semibold text-ink">한마디</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={BODY_MAX}
            rows={3}
            placeholder="꿀팁이나 느낀 점을 적어 주세요"
            className="glass-card mt-1.5 w-full resize-none px-3 py-2.5 text-sm leading-relaxed text-ink outline-none placeholder:text-muted-soft"
          />
        </label>

        <label className="mt-3 flex items-start gap-2 text-xs text-ink-soft">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-current"
          />
          글과 사진에 실명·연락처·집 주소, 다른 사람 얼굴이 없는지 확인했어요
        </label>

        {(problem || ("error" in check && region.trim() !== "")) && (
          <p role="alert" className="mt-3 flex items-center gap-1.5 text-xs text-status-down">
            <TriangleAlert aria-hidden size={13} strokeWidth={1.75} />
            {problem ?? ("error" in check ? check.error : "")}
          </p>
        )}

        <button type="button" disabled={!canSubmit} onClick={submit} className="btn-solid mt-4 w-full px-4 py-3 text-sm">
          {busy && <Loader2 aria-hidden size={16} strokeWidth={1.75} className="animate-spin" />}
          {busy ? "올리는 중" : uploading ? "사진 올리는 중…" : `올리기 · ${authorName}`}
        </button>
      </div>
    </div>
  );
}
