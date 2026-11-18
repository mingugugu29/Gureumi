"use client";

// [커뮤니티] 다른 사람들의 여행 루트·기록 둘러보기. (2026-11-16 오너 요청)
//
// 📈 2026-11-17 — **실제로 올린 글**(사진 포함, 0009)을 맨 위에, 그 아래 예시 글. 서버가 준비 전(503)이면 예시만.
//
// 📈 2026-11-18 오너: "커뮤니티에 사진을 추가할 수 있게" — 피드 맨 위 "사진 추가"(고르면 올리기 창이 사진을 담고 열린다)
//   + 이미 올린 **내 글**에 사진 더 붙이기(0010, 글당 6장까지).
//
// 진짜 올리기·저장·복사는 단계 F(서버 shared_routes)에서 붙인다. 지금은 화면 모양을 먼저 보여 주는 것:
//   검색(제목·지역·장소·글쓴이) / 지역 칩 / 테마 칩 / 최신·인기순 / 카드(루트 미리보기·기록 한 줄·좋아요·저장).
//   좋아요·저장은 이 화면 안에서만 바뀌고 어디에도 남지 않는다. "내 여행으로 가져오기"는 준비 중.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronRight,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  Share2,
  Trash2,
  MessageCircle,
  Search,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import {
  COMMUNITY_THEMES,
  filterRoutes,
  routeRegions,
  SAMPLE_ROUTES,
  type CommunityRoute,
  type CommunitySort,
  type CommunityTheme,
} from "@/modules/community/sampleRoutes";
import { PHOTOS_MAX, postedLabel, type SharedRouteView } from "@/modules/community/post";
import { resizePhoto } from "@/modules/community/resizePhoto";

export interface CommunityFeedProps {
  /** 올리기 버튼. 못 올리는 상태면 reason 을 버튼 대신 보여 준다. files: "사진 추가"로 먼저 고른 사진. */
  share?: { onOpen: (files?: File[]) => void } | { reason: string };
  /** 바뀌면 목록을 다시 불러온다(방금 올린 글이 보이게). */
  reloadKey?: number;
}

type Remote =
  | { kind: "loading" }
  | { kind: "ready"; routes: SharedRouteView[] }
  | { kind: "unconfigured" }
  | { kind: "error" };

/** 올린 글도 같은 검색·칩으로 거른다. */
function matchShared(r: SharedRouteView, q: string, region: string | null, theme: CommunityTheme | null): boolean {
  if (region && r.region !== region) return false;
  if (theme && !r.themes.includes(theme)) return false;
  if (!q) return true;
  const hay = [r.title, r.region, r.authorName, r.body, ...r.days.flat().map((p) => p.name ?? "")]
    .join(" ")
    .toLowerCase();
  return hay.includes(q.toLowerCase());
}

async function errorOf(res: Response, fallback: string): Promise<string> {
  try {
    return ((await res.json()) as { error?: string }).error ?? fallback;
  } catch {
    return fallback;
  }
}

export default function CommunityFeed({ share, reloadKey = 0 }: CommunityFeedProps = {}) {
  const pickRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<string | null>(null);
  const [theme, setTheme] = useState<CommunityTheme | null>(null);
  const [sort, setSort] = useState<CommunitySort>("latest");
  const [liked, setLiked] = useState<ReadonlySet<string>>(new Set());
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);

  const [remote, setRemote] = useState<Remote>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/community/routes", { cache: "no-store" });
      if (res.status === 503) return setRemote({ kind: "unconfigured" });
      if (!res.ok) return setRemote({ kind: "error" });
      const data = (await res.json()) as { routes?: SharedRouteView[] };
      setRemote({ kind: "ready", routes: data.routes ?? [] });
    } catch {
      setRemote({ kind: "error" });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  const shared = useMemo(() => (remote.kind === "ready" ? remote.routes : []), [remote]);
  const sharedShown = useMemo(
    () => shared.filter((r) => matchShared(r, query.trim(), region, theme)),
    [shared, query, region, theme],
  );

  const regions = useMemo(
    () => [...new Set([...shared.map((r) => r.region), ...routeRegions(SAMPLE_ROUTES)])],
    [shared],
  );
  const routes = useMemo(
    () => filterRoutes(SAMPLE_ROUTES, { query, region, theme, sort }),
    [query, region, theme, sort],
  );

  const toggle = (set: ReadonlySet<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };

  return (
    <section className="mt-6" aria-label="커뮤니티">
      {/* 내 루트 올리기 */}
      {share && "onOpen" in share ? (
        <div className="flex gap-2">
          <button type="button" onClick={() => share.onOpen()} className="btn-solid flex-1 px-4 py-3 text-sm">
            <Share2 aria-hidden size={16} strokeWidth={1.75} />내 여행 루트 올리기
          </button>
          {/* 사진부터 고르기 — 고르면 올리기 창이 그 사진을 담고 열린다 */}
          <button type="button" onClick={() => pickRef.current?.click()} className="btn-glass shrink-0 px-4 py-3 text-sm">
            <ImagePlus aria-hidden size={16} strokeWidth={1.75} />사진 추가
          </button>
          <input
            ref={pickRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length > 0) share.onOpen(files);
            }}
          />
        </div>
      ) : share ? (
        <p className="rounded-xl border border-dashed border-line px-3 py-2.5 text-center text-xs text-muted">
          {share.reason}
        </p>
      ) : null}
      {remote.kind === "unconfigured" && (
        <p className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-xs text-muted">
          <Sparkles aria-hidden size={14} strokeWidth={1.75} className="shrink-0" />
          {/* 2026-11-18 오너가 "내 글 사진 추가가 어디 갔냐"고 물었다 — 내 글이 있어야 보이는 버튼이라 미리 알린다 */}
          커뮤니티 서버가 아직 준비 전이라 예시 글만 보여요. 연결되면 내가 올린 글 아래 "사진 추가"로 사진을 더 붙일 수 있어요.
        </p>
      )}

      {/* 검색 */}
      <label className="glass-card mt-4 flex items-center gap-2 px-4 py-2.5">
        <Search aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
        <span className="sr-only">루트 검색</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="지역·장소·제목으로 찾기"
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted-soft"
        />
      </label>

      {/* 지역 */}
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        <Chip active={region === null} onClick={() => setRegion(null)}>
          전체 지역
        </Chip>
        {regions.map((r) => (
          <Chip key={r} active={region === r} onClick={() => setRegion(region === r ? null : r)}>
            {r}
          </Chip>
        ))}
      </div>

      {/* 테마 + 정렬 */}
      <div className="mt-2 flex items-center gap-2">
        <div className="no-scrollbar -ml-4 flex min-w-0 flex-1 gap-2 overflow-x-auto pl-4">
          {COMMUNITY_THEMES.map((t) => (
            <Chip key={t} small active={theme === t} onClick={() => setTheme(theme === t ? null : t)}>
              #{t}
            </Chip>
          ))}
        </div>
        <div role="group" aria-label="정렬" className="inline-flex shrink-0 rounded-full border border-line bg-surface p-0.5">
          {(["latest", "popular"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={sort === s}
              onClick={() => setSort(s)}
              className={[
                "rounded-full px-2.5 py-1 text-xs font-medium transition",
                sort === s ? "bg-ink text-paper" : "text-muted hover:text-ink",
              ].join(" ")}
            >
              {s === "latest" ? "최신" : "인기"}
            </button>
          ))}
        </div>
      </div>

      {/* 실제로 올린 글 */}
      {remote.kind === "loading" && (
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted">
          <Loader2 aria-hidden size={14} className="animate-spin" /> 올린 글을 불러오는 중
        </p>
      )}
      {remote.kind === "error" && (
        <p className="mt-4 text-center text-xs text-muted">
          올린 글을 불러오지 못했어요.{" "}
          <button type="button" onClick={() => void load()} className="font-medium text-ink underline">
            다시 시도
          </button>
        </p>
      )}
      {sharedShown.length > 0 && (
        <ul className="mt-4 grid gap-3 lg:grid-cols-2">
          {sharedShown.map((r) => (
            <li key={r.id}>
              <SharedCard route={r} onChanged={() => void load()} />
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-6 text-xs font-semibold text-muted">예시 글</h3>
      {/* 목록 */}
      {routes.length === 0 ? (
        <p className="glass-card mt-4 px-4 py-8 text-center text-sm text-muted">
          조건에 맞는 루트가 없어요. 검색어나 칩을 바꿔 보세요.
        </p>
      ) : (
        <ul className="mt-2 grid gap-3 lg:grid-cols-2">
          {routes.map((r) => (
            <li key={r.id}>
              <RouteCard
                route={r}
                open={openId === r.id}
                liked={liked.has(r.id)}
                saved={saved.has(r.id)}
                onToggleOpen={() => setOpenId(openId === r.id ? null : r.id)}
                onLike={() => setLiked(toggle(liked, r.id))}
                onSave={() => setSaved(toggle(saved, r.id))}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 실제로 올린 글 카드 — 사진(가로로 넘기기) + 루트 + 한마디. 내 글이면 내리기. */
function SharedCard({ route: r, onChanged }: { route: SharedRouteView; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** 내 글에 사진 더 붙이는 중 — 몇 장 중 몇 장째 */
  const [adding, setAdding] = useState<{ done: number; total: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const days = open ? r.days : r.days.slice(0, 1);
  const room = PHOTOS_MAX - r.photos.length;
  const onDeleted = onChanged;

  /** 사진을 한 장씩 올리고(안 붙음) → 이 글에 붙인다. 붙이지 못하면 올려 둔 사진을 지운다. */
  async function addPhotos(files: File[]) {
    // ref 로 바로 잠근다 — state(adding)는 다음 렌더까지 안 바뀌어 연달아 고르면 둘 다 통과했다(Codex 872c53f ③)
    if (files.length === 0 || busyRef.current) return;
    const picked = files.slice(0, Math.max(0, room));
    setProblem(files.length > room ? `사진은 글마다 ${PHOTOS_MAX}장까지예요` : null);
    if (picked.length === 0) return;
    busyRef.current = true;
    const paths: string[] = [];
    let lastError: string | null = null;
    /**
     * 붙지 못한 사진을 지운다 — **기다린다**(Codex ②). 못 지운 게 있으면 알려 준다(서버가 6시간 뒤 정리).
     *   붙이기 응답만 끊기고 실제로는 붙었어도 안전하다: 서버는 "아직 안 붙은" 사진만 지운다.
     */
    const cleanup = async (): Promise<boolean> => {
      const results = await Promise.allSettled(
        paths.map((p) => fetch(`/api/community/photos?path=${encodeURIComponent(p)}`, { method: "DELETE" })),
      );
      return results.every((x) => x.status === "fulfilled" && (x.value.ok || x.value.status === 404));
    };
    setAdding({ done: 0, total: picked.length });
    try {
      // 한 장씩 차례로 — 올리기 창과 같은 이유(서버 분당 상한·폰 메모리)
      for (const file of picked) {
        try {
          const form = new FormData();
          form.append("file", await resizePhoto(file), "photo.jpg");
          const res = await fetch("/api/community/photos", { method: "POST", body: form });
          if (res.ok) paths.push(((await res.json()) as { path: string }).path);
          else lastError = await errorOf(res, "사진을 올리지 못했어요");
        } catch (e) {
          lastError = e instanceof Error ? e.message : "사진을 올리지 못했어요";
        }
        setAdding((a) => (a ? { ...a, done: a.done + 1 } : a));
      }
      if (paths.length === 0) {
        setProblem(lastError ?? "사진을 올리지 못했어요");
        return;
      }
      const res = await fetch(`/api/community/routes/${r.id}/photos`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ photos: paths }),
      });
      if (!res.ok) {
        const why = await errorOf(res, "사진을 붙이지 못했어요");
        const cleaned = await cleanup();
        setProblem(cleaned ? why : `${why} (올려 둔 사진은 잠시 뒤 자동으로 지워져요)`);
        return;
      }
      if (lastError) setProblem(`일부 사진은 못 올렸어요 — ${lastError}`);
      onChanged();
    } catch {
      const cleaned = await cleanup();
      setProblem(
        cleaned ? "연결이 안 돼 사진을 붙이지 못했어요" : "연결이 안 돼 사진을 붙이지 못했어요 (올려 둔 사진은 잠시 뒤 자동으로 지워져요)",
      );
    } finally {
      busyRef.current = false;
      setAdding(null);
    }
  }

  async function remove() {
    setDeleting(true);
    setProblem(null);
    try {
      const res = await fetch(`/api/community/routes/${r.id}`, { method: "DELETE" });
      if (res.ok || res.status === 404) return onDeleted();
      setProblem("내리지 못했어요. 잠시 뒤 다시 해 주세요");
    } catch {
      setProblem("연결이 안 돼 내리지 못했어요");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <article className="glass-card overflow-hidden">
      {r.photos.length > 0 && (
        <div className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto" aria-label={`사진 ${r.photos.length}장`}>
          {r.photos.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- Supabase 공개 버킷 사진(이미 줄여서 올림)
            <img
              key={src}
              src={src}
              alt={`${r.title} 사진 ${i + 1}`}
              loading="lazy"
              className="aspect-[4/3] w-full shrink-0 snap-center object-cover"
            />
          ))}
        </div>
      )}
      <div className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-ink-soft">
            <MapPin aria-hidden size={12} strokeWidth={1.75} /> {r.region}
          </span>
          <span>·</span>
          <span className="shrink-0">{r.dayCount === 1 ? "당일" : `${r.dayCount - 1}박${r.dayCount}일`}</span>
          <span>·</span>
          <span className="truncate">{r.authorName}</span>
          {r.photos.length > 1 && <span className="shrink-0 tabular-nums text-muted-soft">· 사진 {r.photos.length}</span>}
          <span className="ml-auto shrink-0 tabular-nums text-muted-soft">{postedLabel(r.createdAt)}</span>
        </div>

        <h3 className="mt-2 text-base font-semibold leading-snug text-ink">{r.title}</h3>

        <div className="mt-3 space-y-2">
          {days.map((stops, i) => (
            <div key={i} className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs">
              {r.dayCount > 1 && <span className="mr-1 font-semibold text-muted">Day{i + 1}</span>}
              {stops.length === 0 && <span className="text-muted-soft">비어 있음</span>}
              {stops.map((s, j) => (
                <span key={j} className="inline-flex items-center gap-1">
                  {j > 0 && <ChevronRight aria-hidden size={12} strokeWidth={1.5} className="text-muted-soft" />}
                  <span className="rounded-full bg-paper-soft px-2 py-0.5 text-ink-soft">{s.name ?? "장소"}</span>
                </span>
              ))}
            </div>
          ))}
        </div>

        {r.body && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted">{r.body}</p>}

        {r.themes.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {r.themes.map((t) => (
              <span key={t} className="text-xs text-muted-soft">
                #{t}
              </span>
            ))}
          </div>
        )}

        {(r.mine || r.dayCount > 1) && (
          <div className="mt-3 flex items-center gap-2 border-t border-line/60 pt-3">
            {r.mine && (
              <span className="rounded-full border border-line px-1.5 py-px text-[10px] font-medium text-muted">내 글</span>
            )}
            {r.dayCount > 1 && (
              <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                className="text-xs font-medium text-muted hover:text-ink"
              >
                {open ? "접기" : `Day ${r.dayCount}개 모두 보기`}
              </button>
            )}
            {r.mine && room > 0 && !confirming && (
              <>
                <button
                  type="button"
                  disabled={adding !== null}
                  onClick={() => fileRef.current?.click()}
                  className="ml-auto inline-flex items-center gap-1 text-xs text-muted hover:text-ink disabled:opacity-60"
                >
                  {adding ? (
                    <>
                      <Loader2 aria-hidden size={13} className="animate-spin" /> 사진 올리는 중 {adding.done}/{adding.total}
                    </>
                  ) : (
                    <>
                      <ImagePlus aria-hidden size={13} strokeWidth={1.5} /> 사진 추가
                    </>
                  )}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    void addPhotos(files);
                  }}
                />
              </>
            )}
            {r.mine &&
              (confirming ? (
                <span className="ml-auto flex items-center gap-1.5">
                  <button type="button" onClick={() => setConfirming(false)} className="btn-glass px-3 py-1.5 text-xs">
                    그대로
                  </button>
                  <button type="button" disabled={deleting} onClick={remove} className="btn-solid px-3 py-1.5 text-xs">
                    {deleting ? "내리는 중" : "내리기"}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={adding !== null}
                  onClick={() => setConfirming(true)}
                  className={`${room > 0 ? "ml-3" : "ml-auto"} inline-flex items-center gap-1 text-xs text-muted hover:text-ink disabled:opacity-60`}
                >
                  <Trash2 aria-hidden size={13} strokeWidth={1.5} /> 내리기
                </button>
              ))}
          </div>
        )}
        {problem && <p className="mt-2 text-xs text-status-down">{problem}</p>}
      </div>
    </article>
  );
}

function Chip({
  active,
  small,
  onClick,
  children,
}: {
  active: boolean;
  small?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={[
        "shrink-0 rounded-full border transition",
        small ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
        active ? "border-ink bg-ink font-medium text-paper" : "border-line bg-surface text-ink hover:bg-paper",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function RouteCard({
  route: r,
  open,
  liked,
  saved,
  onToggleOpen,
  onLike,
  onSave,
}: {
  route: CommunityRoute;
  open: boolean;
  liked: boolean;
  saved: boolean;
  onToggleOpen: () => void;
  onLike: () => void;
  onSave: () => void;
}) {
  const days = open ? r.route : r.route.slice(0, 1);
  return (
    <article className="glass-card p-4">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="inline-flex items-center gap-1 font-medium text-ink-soft">
          <MapPin aria-hidden size={12} strokeWidth={1.75} /> {r.region}
        </span>
        <span>·</span>
        <span>{r.days === 1 ? "당일" : `${r.days - 1}박${r.days}일`}</span>
        <span>·</span>
        <span>{r.author}</span>
        {/* 카드마다 "예시" — 위 안내를 지나 스크롤하면 진짜 글처럼 보일 수 있다(Codex H) */}
        <span className="ml-auto rounded-full border border-line px-1.5 py-px text-[10px] font-medium text-muted">
          예시
        </span>
        <span className="tabular-nums text-muted-soft">{r.postedAt.slice(5).replace("-", ".")}</span>
      </div>

      <h3 className="mt-2 text-base font-semibold leading-snug text-ink">{r.title}</h3>

      {/* 루트 미리보기 — 장소를 화살표로 잇는다 */}
      <div className="mt-3 space-y-2">
        {days.map((stops, i) => (
          <div key={i} className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs">
            {r.days > 1 && <span className="mr-1 font-semibold text-muted">Day{i + 1}</span>}
            {stops.map((name, j) => (
              <span key={j} className="inline-flex items-center gap-1">
                {j > 0 && <ChevronRight aria-hidden size={12} strokeWidth={1.5} className="text-muted-soft" />}
                <span className="rounded-full bg-paper-soft px-2 py-0.5 text-ink-soft">{name}</span>
              </span>
            ))}
          </div>
        ))}
      </div>

      <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted">“{r.excerpt}”</p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {r.themes.map((t) => (
          <span key={t} className="text-xs text-muted-soft">
            #{t}
          </span>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-1 border-t border-line/60 pt-3">
        <Action icon={Heart} label="좋아요" count={r.likes + (liked ? 1 : 0)} active={liked} onClick={onLike} />
        <Action icon={Bookmark} label="저장" count={r.saves + (saved ? 1 : 0)} active={saved} onClick={onSave} />
        <span className="inline-flex items-center gap-1 px-2 py-1 text-xs tabular-nums text-muted">
          <MessageCircle aria-hidden size={14} strokeWidth={1.5} /> {r.comments}
        </span>
        {r.days > 1 && (
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={open}
            className="ml-auto text-xs font-medium text-muted hover:text-ink"
          >
            {open ? "접기" : `Day ${r.days}개 모두 보기`}
          </button>
        )}
        <button
          type="button"
          disabled
          title="준비 중이에요"
          className={`btn-glass px-3 py-1.5 text-xs ${r.days > 1 ? "ml-2" : "ml-auto"}`}
        >
          내 여행으로 가져오기
        </button>
      </div>
    </article>
  );
}

function Action({
  icon: Icon,
  label,
  count,
  active,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${label} ${count}`}
      className={[
        "inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs tabular-nums transition",
        active ? "text-status-up" : "text-muted hover:text-ink",
      ].join(" ")}
    >
      <Icon aria-hidden size={14} strokeWidth={1.75} className={active ? "fill-current" : undefined} />
      {count}
    </button>
  );
}
