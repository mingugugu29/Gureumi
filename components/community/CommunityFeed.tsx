"use client";

// [커뮤니티] 다른 사람들의 여행 루트·기록 둘러보기 — **예시 데이터** 화면. (2026-11-16 오너 요청)
//
// 진짜 올리기·저장·복사는 단계 F(서버 shared_routes)에서 붙인다. 지금은 화면 모양을 먼저 보여 주는 것:
//   검색(제목·지역·장소·글쓴이) / 지역 칩 / 테마 칩 / 최신·인기순 / 카드(루트 미리보기·기록 한 줄·좋아요·저장).
//   좋아요·저장은 이 화면 안에서만 바뀌고 어디에도 남지 않는다. "내 여행으로 가져오기"는 준비 중.
import { useMemo, useState } from "react";
import {
  Bookmark,
  ChevronRight,
  Heart,
  MapPin,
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

export default function CommunityFeed() {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<string | null>(null);
  const [theme, setTheme] = useState<CommunityTheme | null>(null);
  const [sort, setSort] = useState<CommunitySort>("latest");
  const [liked, setLiked] = useState<ReadonlySet<string>>(new Set());
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);

  const regions = useMemo(() => routeRegions(SAMPLE_ROUTES), []);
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
      <div className="flex items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-xs text-muted">
        <Sparkles aria-hidden size={14} strokeWidth={1.75} className="shrink-0" />
        지금 보이는 글은 화면 예시예요. 내 여행 올리기·가져오기는 곧 열려요.
      </div>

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

      {/* 목록 */}
      {routes.length === 0 ? (
        <p className="glass-card mt-4 px-4 py-8 text-center text-sm text-muted">
          조건에 맞는 루트가 없어요. 검색어나 칩을 바꿔 보세요.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 lg:grid-cols-2">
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
