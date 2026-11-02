"use client";

// [여행루트] 루트 편집기 — V3의 본체. (V3 / V3-b 표지연결 / V3-c 전체보기)
//
// 지금은 목업 데이터를 메모리에서만 고친다(저장 없음, 장소 Google 호출 없음).
// V4에서 ① 후보 담기를 실제 추천/검색으로 ② 상태 변경을 Supabase 쓰기로 교체한다.
// 그때 바뀌는 건 "핸들러 안쪽"뿐이고, 아래 UI와 모듈 호출 구조는 그대로 간다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { ActorRef, Day, Stop, Trip, TripMember, TripRole } from "@/types";
import { moveStop, nextSortKey } from "@/modules/trip/reorder";
import { dayDistanceM } from "@/modules/trip/route";
import { draftToQuery } from "@/modules/trip/draft";
import { mockCandidates } from "@/modules/trip/mock";
import { stopFromSearch } from "@/modules/trip/placeFromSearch";
import type { PlaceSelection } from "@/modules/location/geocode";
import { dayColor } from "@/modules/map/tripMarkers";
import { useWeather } from "@/modules/weather/useWeather";
import { can, denialReason } from "@/modules/party/permissions";
import { toggleVote } from "@/modules/party/votes";
import { markDirection } from "@/modules/shell/navDirection";
import AppHeader from "../shell/AppHeader";
import PageShell from "../shell/PageShell";
import RoleBanner, { type RolePreview } from "../party/RoleBanner";
import InviteSheet from "../party/InviteSheet";
import MemberSheet from "../party/MemberSheet";
import StopSearchSheet from "./StopSearchSheet";
import DayTabs, { ALL_DAYS, formatDate, type DaySelection } from "./DayTabs";
import StopList from "./StopList";
import TripMap, { type TripMapGroup } from "./TripMap";
import WeatherBadge from "./WeatherBadge";
import WeatherScene from "./WeatherScene";

export interface RouteEditorProps {
  initialTrip: Trip;
  /** 숙소 표시 이름(표지에서 고른 여행지). */
  baseLabel?: string;
  /**
   * 보는 사람의 권한. 기본은 주최자 — 내가 만든 여행을 여는 경우다.
   * 게스트는 초대 링크로 들어올 때 서버가 정해 준다(V5-b).
   */
  role?: TripRole;
  /** 내 표시 이름(게스트 닉네임). 배너에만 쓰인다. */
  displayName?: string;
  /**
   * 내 신원. 투표가 내 것인지, 담은 장소가 내 것인지의 유일한 근거다. (V5-c)
   * 서버가 쿠키를 보고 정해 준다 — 화면이 만들어 내지 않는다.
   */
  me?: ActorRef | null;
  /**
   * 일행 목록 — 투표자 이름을 붙이는 재료. (V5-c)
   *
   * 서버에서 **미리 받아 두는** 이유: 이름을 브라우저에서 불러오면 첫 그림에 "2명이
   *   좋아해요"가 떴다가 잠시 뒤 "민영 · 현우"로 바뀐다. 목록은 편집기를 여는 순간
   *   이미 알 수 있는 값이라 그 깜빡임을 겪을 이유가 없다.
   *   (일행 시트는 열 때 **다시** 읽는다 — 그 사이 누가 들어왔을 수 있다.)
   */
  members?: readonly TripMember[];
  /** 목업 전용 권한 미리보기 — 함수가 아니라 평범한 값이어야 한다(RolePreview 주석 참고). */
  rolePreview?: RolePreview;
}

export default function RouteEditor({
  initialTrip,
  baseLabel,
  role = "owner",
  displayName,
  me = null,
  members = [],
  rolePreview,
}: RouteEditorProps) {
  const router = useRouter();
  const [trip, setTrip] = useState<Trip>(initialTrip);
  const [selection, setSelection] = useState<DaySelection>(
    initialTrip.days[0]?.id ?? ALL_DAYS,
  );
  const [highlightedStopId, setHighlightedStopId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<"map" | "list">("list");
  /** 직전 순서변경에서 DB에 써야 했던 행 수 — "한 줄만 쓴다"를 눈으로 확인하기 위한 표시. */
  const [lastWriteCount, setLastWriteCount] = useState<number | null>(null);
  /**
   * 초대 시트가 열려 있는지. (V5-b)
   * 시트를 **열 때만** 마운트한다 — 마운트되는 순간 목록을 불러오므로,
   * 항상 띄워 두면 편집기를 열 때마다 쓰지도 않을 요청이 한 번 나간다.
   */
  const [inviteOpen, setInviteOpen] = useState(false);
  /**
   * 검색 시트를 열어 둔 Day. null 이면 닫힘. (V5-d)
   * boolean 이 아니라 **Day id** 를 담는 이유: 전체 보기에서는 Day 섹션이 여러 개라
   * "어느 Day 의 버튼을 눌렀는지"를 같이 기억해야 엉뚱한 날에 담긴다.
   */
  const [searchDayId, setSearchDayId] = useState<string | null>(null);
  /** 일행 목록 시트가 열려 있는지. (V5-c) 초대 시트와 같은 이유로 열 때만 마운트한다. */
  const [membersOpen, setMembersOpen] = useState(false);

  const showingAll = selection === ALL_DAYS;
  /** 지금 화면에 보이는 Day들. 전체 보기면 전부. */
  const visibleDays: Day[] = showingAll
    ? trip.days
    : trip.days.filter((d) => d.id === selection);

  const mapGroups: TripMapGroup[] = visibleDays.map((d) => ({
    dayId: d.id,
    dayIndex: d.dayIndex,
    stops: d.stops,
  }));

  const visibleStopCount = visibleDays.reduce(
    (sum, d) => sum + d.stops.length,
    0,
  );

  /** 여행 전체 방문지 — 일행별 "몇 곳 담음/투표"는 보이는 Day 가 아니라 전체 기준이다. */
  const allStops = useMemo(
    () => trip.days.flatMap((d) => d.stops),
    [trip.days],
  );

  /** 보이는 Day들의 이동거리 합(근사치). */
  const totalDistM = useMemo(() => {
    const sum = visibleDays.reduce(
      (acc, d) => acc + (dayDistanceM(d.stops, trip.base) ?? 0),
      0,
    );
    return visibleStopCount > 0 ? sum : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleDays, trip.base, visibleStopCount]);

  // 날씨 — 키가 없거나 실패해도 화면은 그대로 동작한다(조용히 비운다)
  const tripDates = useMemo(
    () => trip.days.map((d) => d.date).filter((d): d is string => Boolean(d)),
    [trip.days],
  );
  const weather = useWeather(trip.base, tripDates);

  /** 화면 분위기는 "지금 보고 있는 날"을 따른다. 전체 보기면 첫날 기준. */
  const sceneCondition =
    (visibleDays[0]?.date
      ? weather.byDate.get(visibleDays[0].date)?.condition
      : null) ?? null;

  /** "여행지·날짜 수정"으로 표지에 되돌릴 현재 값. */
  const editQuery = useMemo(
    () =>
      draftToQuery({
        title: trip.title,
        placeName: baseLabel ?? "",
        base: trip.base,
        startDate: trip.startDate,
        endDate: trip.endDate,
        moodIds: trip.moodIds,
      }).toString(),
    [trip, baseLabel],
  );

  /** 특정 Day의 stops만 바꾼 새 trip 상태를 만든다. */
  function updateStops(dayId: string, next: Stop[]) {
    setTrip((prev) => ({
      ...prev,
      days: prev.days.map((d) => (d.id === dayId ? { ...d, stops: next } : d)),
    }));
  }

  // 핸들러마다 권한을 한 번 더 확인한다. 화면에서 버튼을 숨기는 것과 별개로,
  //   호출 경로가 하나 늘어날 때(키보드 단축키·V4의 서버 응답 재적용 등) 여기가 마지막 방어선이다.
  function handleMove(dayId: string, stopId: string, toIndex: number) {
    if (!can(role, "stop:reorder")) return;
    const day = trip.days.find((d) => d.id === dayId);
    if (!day) return;
    const { stops, updates } = moveStop(day.stops, stopId, toIndex);
    if (updates.length === 0) return;
    updateStops(dayId, stops);
    setLastWriteCount(updates.length);
    // V4: 여기서 updates 만 서버로 보낸다 — 전체가 아니라 바뀐 행만.
  }

  function handleVote(dayId: string, stopId: string) {
    if (!can(role, "stop:vote")) return;
    const day = trip.days.find((d) => d.id === dayId);
    if (!day) return;
    // 내 voter_key 를 넣거나 뺀다 — 숫자를 ±1 하지 않는다. (V5-c)
    //   숫자만 고치면 "3표인데 이름은 둘"이 되고, 그 어긋남은 되돌릴 방법이 없다.
    updateStops(
      dayId,
      day.stops.map((s) =>
        s.id === stopId ? { ...s, voters: toggleVote(s.voters, me) } : s,
      ),
    );
  }

  function handleDelete(dayId: string, stopId: string) {
    if (!can(role, "stop:delete")) return;
    const day = trip.days.find((d) => d.id === dayId);
    if (!day) return;
    updateStops(
      dayId,
      day.stops.filter((s) => s.id !== stopId),
    );
  }

  /** 목업 후보를 맨 뒤에 담는다. V4에서 추천/검색 시트로 교체. */
  function handleAddMock(dayId: string) {
    if (!can(role, "stop:add")) return;
    const day = trip.days.find((d) => d.id === dayId);
    if (!day) return;
    const [candidate] = mockCandidates(
      day.id,
      day.stops.length,
      trip.base,
      me ?? undefined,
    );
    if (!candidate) return;
    updateStops(dayId, [
      ...day.stops,
      { ...candidate, dayId: day.id, sortKey: nextSortKey(day.stops) },
    ]);
  }

  /** 직접 검색으로 고른 장소를 맨 뒤에 담는다. (V5-d) */
  function handleAddSearched(dayId: string, selection: PlaceSelection) {
    if (!can(role, "stop:add")) return;
    const day = trip.days.find((d) => d.id === dayId);
    if (!day) return;
    updateStops(dayId, [
      ...day.stops,
      stopFromSearch({
        dayId,
        sortKey: nextSortKey(day.stops),
        selection,
        // 서버가 쿠키로 정해 준 내 신원. (V5-c 전에는 "g_me" 가 박혀 있었다 —
        //   그 상태로는 누가 담았는지가 늘 같은 사람이었다.)
        addedBy: me,
      }),
    ]);
    setSearchDayId(null);
  }

  if (trip.days.length === 0) return null;

  /**
   * 표지로 되돌아가는 길. 주최자만 — 일행이 날짜를 바꾸면 남의 일정이
   * 통째로 흔들린다(기획서 §7-1). 권한이 없으면 뒤로가기 자체를 안 그린다.
   */
  const backToCover = can(role, "trip:dates")
    ? { href: `/trip/new?${editQuery}`, label: "여행지·날짜 수정으로" }
    : undefined;

  return (
    <>
      {/* 날씨 배경은 셸 **밖**에 둔다 — 화면 전환 중 transform 에 끌려다니면 안 된다.
          이유는 globals.css 의 화면 전환 주석에 적어 뒀다. */}
      <WeatherScene condition={sceneCondition} />

      <PageShell
        header={
          <AppHeader
            title={trip.title}
            subtitle={`${trip.startDate} ~ ${trip.endDate} · ${trip.days.length}일`}
            back={backToCover}
            // 초대받은 일행에게는 "2단계 중 2번째"가 아무 뜻이 없다 — 흐름을 거친 게 아니다.
            step={backToCover ? { current: 2, total: 2 } : undefined}
          />
        }
      >
        <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-5 pb-safe lg:py-8">
          {/* 헤더 — 폰에서는 상단 고정 헤더가 이 일을 대신한다(제목·날짜·수정 모두).
              그래서 폰에서 남는 건 초대 버튼뿐이고, 그것마저 없는 권한(보기 전용)에서는
              아래 여백을 주지 않는다 — 안 보이는 것이 자리를 차지하면 안 된다. */}
          {/* 일행 목록은 **모든 권한**이 볼 수 있어서(MemberSheet 주석) 아래 버튼줄은
              언제나 자리가 있다 — V5-b 처럼 권한에 따라 여백을 지울 필요가 없어졌다. */}
          <header className="mb-5 flex flex-wrap items-start justify-between gap-3 lg:mb-5">
            <div className="hidden lg:block">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
                ✈️ 함께 짜는 여행 루트
              </span>
              <h1 className="mt-2 text-2xl font-bold tracking-tightish text-ink sm:text-3xl">
                {trip.title}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                <span>
                  {trip.startDate} ~ {trip.endDate} · {trip.days.length}일
                </span>
                {/* 여행지·날짜는 언제든 바꿀 수 있어야 한다 — 표지로 현재 값을 들고 돌아간다.
                    단 주최자만. 일행이 날짜를 바꾸면 남의 일정이 통째로 흔들린다(기획서 §7-1). */}
                {can(role, "trip:dates") && (
                  <Link
                    href={`/trip/new?${editQuery}`}
                    onClick={() => markDirection("back")}
                    className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted transition hover:border-brand-300 hover:text-brand-700"
                  >
                    ✏️ 여행지·날짜 수정
                  </Link>
                )}
              </p>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              {/* 일행 목록 — 권한을 보지 않는다. 같이 짜는 사람이 누군지는
                  권한이 아니라 화면의 일부다(members 라우트 주석). */}
              <button
                type="button"
                onClick={() => setMembersOpen(true)}
                className="flex-1 rounded-full border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink transition hover:border-brand-300 hover:text-brand-700 sm:flex-none sm:py-2"
              >
                👥 일행{members.length > 0 ? ` ${members.length}` : ""}
              </button>
              {/* 초대 링크 관리는 주최자만 — 일행이 또 다른 일행을 부를 수 없다 */}
              {can(role, "invite:manage") && (
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="flex-1 rounded-full border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink transition hover:border-brand-300 hover:text-brand-700 sm:flex-none sm:py-2"
                >
                  🔗 일행 초대
                </button>
              )}
            </div>
          </header>

          {/* 지금 무슨 권한으로 보고 있는지 — 못 하는 이유를 화면이 먼저 말한다 */}
          <RoleBanner
            role={role}
            displayName={displayName}
            preview={rolePreview}
          />

          <DayTabs
            days={trip.days}
            selection={selection}
            weatherByDate={weather.byDate}
            onSelect={(next) => {
              setSelection(next);
              setLastWriteCount(null);
              setHighlightedStopId(null);
            }}
          />

          {/* 요약 */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="font-semibold text-ink">
              {showingAll ? "전체 일정" : `Day${visibleDays[0]?.dayIndex}`} ·{" "}
              {visibleStopCount}곳
            </span>
            {totalDistM != null && (
              <span className="text-muted">
                이동 약 {(totalDistM / 1000).toFixed(1)}km
              </span>
            )}
            {!showingAll && visibleDays[0]?.date && (
              <WeatherBadge weather={weather.byDate.get(visibleDays[0].date)} />
            )}
            {!showingAll && visibleDays[0]?.memo && (
              <span className="text-muted-soft">📝 {visibleDays[0].memo}</span>
            )}
          </div>

          {weather.problem && (
            <p className="mt-2 text-xs text-muted-soft">
              🌤️ 날씨를 불러오지 못했어요 —{" "}
              <span className="text-muted">{weather.problem}</span>
            </p>
          )}

          {/* 모바일 전환 */}
          <div className="mt-4 flex gap-2 lg:hidden">
            {(["list", "map"] as const).map((pane) => (
              <button
                key={pane}
                type="button"
                onClick={() => setMobilePane(pane)}
                className={[
                  "flex-1 rounded-full border px-4 py-2.5 text-sm transition sm:py-2",
                  mobilePane === pane
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-white text-muted",
                ].join(" ")}
              >
                {pane === "list" ? "목록" : "지도"}
              </button>
            ))}
          </div>

          {/* 본문: 지도 + 목록 */}
          <div className="mt-4 gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
            <div
              className={[
                "h-[360px] sm:h-[420px] lg:h-[620px] lg:sticky lg:top-4",
                mobilePane === "map" ? "block" : "hidden",
                "lg:block",
              ].join(" ")}
            >
              <TripMap
                base={trip.base}
                groups={mapGroups}
                highlightedStopId={highlightedStopId}
                onMarkerClick={setHighlightedStopId}
                // 🆕 지도 위에도 그날 날씨가 내린다(W4). 화면 배경과 같은 값을 쓴다 —
                //    배경은 비인데 지도는 맑으면 둘 중 하나가 거짓말이 된다.
                weather={sceneCondition}
                // 전체 보기에서는 Day 가 여럿이라 "이 날"이 어느 날인지 모호하다 → 한마디를 끈다.
                weatherQuip={!showingAll}
              />
            </div>

            <div
              className={[
                "mt-4 lg:mt-0",
                mobilePane === "list" ? "block" : "hidden",
                "lg:block",
              ].join(" ")}
            >
              {/* 전체 보기에서는 숙소를 맨 위에 한 번만 보여주고, Day를 섹션으로 쌓는다 */}
              {visibleDays.map((day, i) => (
                <section key={day.id} className={i > 0 ? "mt-6" : ""}>
                  {showingAll && (
                    <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                      <span
                        aria-hidden
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ background: dayColor(day.dayIndex).base }}
                      />
                      Day{day.dayIndex}
                      <span className="font-normal text-muted-soft">
                        {formatDate(day.date)} · {day.stops.length}곳
                      </span>
                      {day.date && (
                        <WeatherBadge weather={weather.byDate.get(day.date)} />
                      )}
                    </h2>
                  )}

                  <StopList
                    base={trip.base}
                    stops={day.stops}
                    dayIndex={day.dayIndex}
                    role={role}
                    me={me}
                    members={members}
                    showBase={i === 0}
                    baseLabel={baseLabel}
                    highlightedStopId={highlightedStopId}
                    onMove={(stopId, toIndex) => handleMove(day.id, stopId, toIndex)}
                    onVote={(stopId) => handleVote(day.id, stopId)}
                    onDelete={(stopId) => handleDelete(day.id, stopId)}
                    onHighlight={setHighlightedStopId}
                  />

                  {/* 장소를 담을 수 없는 권한(보기 전용)에게는 버튼을 보여주지 않는다 */}
                  {can(role, "stop:add") ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddMock(day.id)}
                        className="flex-1 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-600"
                      >
                        + 추천 받기{showingAll ? ` (Day${day.dayIndex})` : ""}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSearchDayId(day.id)}
                        className="flex-1 rounded-xl border border-line bg-white px-4 py-3 text-sm font-medium text-ink transition hover:border-brand-300 hover:text-brand-700"
                      >
                        + 직접 검색해서 추가
                      </button>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-2.5 text-center text-xs text-muted-soft">
                      {denialReason(role, "stop:add")}
                    </p>
                  )}
                </section>
              ))}

              {lastWriteCount != null && (
                <p className="mt-3 rounded-xl bg-paper-soft px-3 py-2 text-xs text-muted">
                  방금 순서 변경으로 저장이 필요한 줄:{" "}
                  <strong className="text-ink">{lastWriteCount}개</strong>
                  <span className="text-muted-soft">
                    {" "}
                    — 일행이 동시에 편집해도 부딪히지 않는 이유
                  </span>
                </p>
              )}
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-muted-soft">
            ⚠️ 지금은 목업 데이터입니다. 새로고침하면 처음 상태로 돌아갑니다. (V4에서 저장 연결)
          </p>
        </div>
      </PageShell>

      {/* 초대 시트도 셸 **밖**이다 — position:fixed 가 전환 중 transform 안에 있으면
          화면 기준이 아니라 그 상자 기준이 돼서 시트가 비뚤게 뜬다(WeatherScene 과 같은 이유).
          권한을 한 번 더 보는 이유: 열어 두고 권한이 바뀌는 경로(V4의 서버 응답 재적용)가
          생겼을 때 여기가 마지막 방어선이다. */}
      {inviteOpen && can(role, "invite:manage") && (
        <InviteSheet tripId={trip.id} onClose={() => setInviteOpen(false)} />
      )}

      {/* 일행 목록도 같은 이유로 셸 밖이다. 권한은 보지 않는다(모두 볼 수 있다).
          나간 뒤에는 홈으로 보낸다 — 방금 신원을 버린 사람에게 편집기를 계속
          보여주면 그 화면은 이미 남의 여행이다. */}
      {membersOpen && (
        <MemberSheet
          tripId={trip.id}
          stops={allStops}
          onLeave={(path) => {
            setMembersOpen(false);
            markDirection("back");
            router.push(path);
            // 서버 컴포넌트가 **쿠키 없는 상태로** 다시 판정하게 한다(JoinForm 과 같은 이유)
            router.refresh();
          }}
          onClose={() => setMembersOpen(false)}
        />
      )}

      {/* 검색 시트도 같은 이유로 셸 밖이다. 권한은 여기서도 한 번 더 본다. */}
      {searchDayId && can(role, "stop:add") && (
        <StopSearchSheet
          dayIndex={
            trip.days.find((d) => d.id === searchDayId)?.dayIndex ?? 1
          }
          onPick={(selection) => handleAddSearched(searchDayId, selection)}
          onClose={() => setSearchDayId(null)}
        />
      )}
    </>
  );
}
