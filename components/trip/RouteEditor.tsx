"use client";

// [여행루트] 루트 편집기 — V3의 본체. (V3 / V3-b 표지연결 / V3-c 전체보기)
//
// 지금은 목업 데이터를 메모리에서만 고친다(저장 없음, 장소 Google 호출 없음).
// V4에서 ① 후보 담기를 실제 추천/검색으로 ② 상태 변경을 Supabase 쓰기로 교체한다.
// 그때 바뀌는 건 "핸들러 안쪽"뿐이고, 아래 UI와 모듈 호출 구조는 그대로 간다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ActorRef,
  Day,
  LatLng,
  Stop,
  Trip,
  TripMember,
  TripRole,
  WeatherCondition,
} from "@/types";
import { moveStop, nextSortKey, sortStops } from "@/modules/trip/reorder";
import { reindex } from "@/modules/trip/sortKey";
import {
  autoFillDay,
  excludeFrom,
  pickOne,
  sampleCandidates,
  stopFromRecommended,
  DEFAULT_RADIUS,
  radiusForMode,
  type CandidatesByCategory,
  type PickKind,
} from "@/modules/trip/recommend";
import RecommendSheet from "./RecommendSheet";
import { applyDraftPlans, DRAFT_PLANS_KEY, readDraftPlans, type DraftPlan } from "@/modules/trip/draftPlans";
import { markServerSaved, newLocalId, writeLocalTrip, type WriteResult } from "@/modules/trip/localTrips";
import AutoFillBar from "./AutoFillBar";
import { optimizeOrder } from "@/modules/trip/optimizeOrder";
import {
  applyMeasuredLegs,
  routeLegs,
  routePoints,
  sumLegs,
  type RouteLeg,
} from "@/modules/trip/route";
import {
  DEFAULT_TRAVEL_MODE,
  formatDistance,
  formatDuration,
  type TravelMode,
} from "@/modules/trip/travel";
import { useTripTravel } from "@/modules/trip/useTripTravel";
import {
  companionView,
  dayDiff,
  todayLocal,
} from "@/modules/companion/mood";
import { draftToQuery } from "@/modules/trip/draft";
import { stopFromSearch } from "@/modules/trip/placeFromSearch";
import {
  applySavedNotes,
  nextSavedNotes,
  noteBackupKey,
  noteStorageKey as noteStorageKeyFor,
  photoStorageKey,
  readSavedNotes,
} from "@/modules/trip/stopNotes";
import type { NoteSaveResult } from "./StopDetailSheet";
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
import StopDetailSheet from "./StopDetailSheet";
import StopSearchSheet from "./StopSearchSheet";
import TravelModeToggle from "./TravelModeToggle";
import Companion from "./Companion";
import TravelJournal from "./TravelJournal";
import { sameActor } from "@/modules/party/identity";
import { gurumiOf, type GurumiStyle } from "@/modules/companion/gurumiStyle";
import { isTravelling, souvenirFor, souvenirTripKey, souvenirUnlocked } from "@/modules/companion/souvenir";
import { stopFromImported, type ImportablePlace } from "@/modules/trip/importPlaces";
import SaveTripControl from "./SaveTripControl";
import { usePhoneFrameHost } from "@/components/shell/PhoneFrame";
import { framesThisWindow, replaceTopIfFramed } from "@/modules/shell/phoneFrame";
import { applyIdMap, type SaveResponse } from "@/modules/trip/tripRows";
import DayTabs, { ALL_DAYS, formatDate, type DaySelection } from "./DayTabs";
import StopList from "./StopList";
import TidyBar from "./TidyBar";
import TripTabBar from "./TripTabBar";
import CommunityFeed from "../community/CommunityFeed";
import ShareRouteSheet from "../community/ShareRouteSheet";
import { readNickname } from "@/modules/profile/nickname";
import { routeForShare } from "@/modules/community/post";
import {
  CloudOff,
  UserPlus,
  NotebookPen,
  Pencil,
  Plane,
  Search,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { DEFAULT_TRIP_TAB, parseTripTab, searchWithTab, TRIP_TABS, type TripTab } from "@/modules/trip/tripTab";
import TripMap, { type TripMapGroup } from "./TripMap";
import WeatherBadge from "./WeatherBadge";

export interface RouteEditorProps {
  initialTrip: Trip;
  recordKey?: string;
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
  /**
   * 연출 미리보기 — 비·눈이 어떻게 보이는지 아무 날에나 확인하려고 둔다(`?sky=rain`).
   *
   * **연출만** 바꾼다. 날씨 배지·온도·강수확률은 예보 그대로다 —
   *   예보를 주소창으로 바꿀 수 있으면 그건 예보가 아니다(scene.ts `isWeatherCondition`).
   */
  skyPreview?: WeatherCondition | null;
  /**
   * Supabase 에 저장한 여행을 열었으면 그 정보(/trip/[id]). 아직 저장 전이면 없다.
   * 저장한 여행에서는
   *   · 메모가 **DB 에 저장**된다(브라우저 메모 저장소를 쓰지 않는다 — 다른 일행의 수정을 덮으면 안 된다)
   *   · "여행지·날짜 수정"을 숨긴다 — 표지로 돌아가면 새 일정표가 만들어져 저장한 여행과 끊긴다
   */
  saved?: { id: string; updatedAt: string } | null;
  /**
   * 일행·초대를 **메모리 목업**(V5)으로 돌리는 여행인가(샘플·초안).
   * 저장한 여행(`saved`)은 2026-11-13 부터 Supabase 로 일행·초대·코멘트가 돈다(0006) —
   *   그래서 일행 UI 는 `partyMock || saved` 일 때 보인다.
   */
  partyMock?: boolean;
  /**
   * 처음 열 탭(📋 일정 / 🗺️ 지도 / 📖 기록 / 👥 일행). (v3-G)
   * 서버 page 가 주소의 `?tab=` 을 읽어 내려 준다 — 클라이언트에서 useSearchParams 를 쓰면
   *   Suspense 경계가 필요하고 첫 그림이 기본 탭으로 깜빡인다(Codex 0-4).
   */
  initialTab?: TripTab;
  /**
   * 이 폰에 저장한 여행이면 그 id 와 읽었던 rev(/trip/local/[id]). (2026-11-17 오너: 내 여행은 폰에 바로)
   * 있으면 고칠 때마다 이 폰에 **자동 저장**한다(localTrips.ts). 서버 "저장"을 누르면 그 뒤로는 서버 여행이 원본.
   */
  local?: { id: string; rev: number } | null;
}

export default function RouteEditor({
  initialTrip,
  recordKey = initialTrip.id,
  baseLabel,
  role = "owner",
  displayName,
  me = null,
  members = [],
  rolePreview,
  skyPreview = null,
  saved = null,
  partyMock = true,
  initialTab = DEFAULT_TRIP_TAB,
  local = null,
}: RouteEditorProps) {
  const router = useRouter();
  const [trip, setTrip] = useState<Trip>(initialTrip);
  /**
   * 이 폰 자동 저장 상태. rev 는 ref — 저장할 때마다 바뀌고 화면에는 안 보인다.
   * 실패(용량·다른 탭 충돌·공유됨)면 자동 저장을 멈추고 이유를 띄운다 — 조용히 계속 실패하면 안 된다.
   */
  const localRev = useRef<number | null>(local?.rev ?? null);
  const [localState, setLocalState] = useState<"saved" | Exclude<WriteResult, { ok: true }>["reason"]>("saved");
  const localStopped = useRef(false);
  const pendingLocal = useRef<Trip | null>(null);
  /** 초안을 폰에 처음 저장하지 못한 이유 — 조용히 넘어가면 "저장되는 줄" 안다(Codex 결과 검증). */
  const [draftSaveFail, setDraftSaveFail] = useState<Exclude<WriteResult, { ok: true }>["reason"] | null>(null);
  // 장소 메모는 Supabase 연결 전까지 **이 브라우저에만** 저장한다(modules/trip/stopNotes.ts).
  //   새로고침해도 남도록 첫 그림 뒤에 저장본을 덮어쓴다. 서버 렌더와 첫 그림이 같아야
  //   hydration 경고가 안 나므로 useState 초기값이 아니라 effect 에서 읽는다.
  const noteStorageKey = noteStorageKeyFor(recordKey);
  const localNotes = !saved;
  /** 일행·초대 UI 를 켤지. 목업 여행이거나, 실DB 에 저장한 여행이면 켠다. */
  const partyOn = partyMock || Boolean(saved);
  /** 일행 코멘트 — 저장한 여행과 샘플 여행에서만. 초안(trip_draft)은 모든 초안이 한 칸을 나눠 써서 뺀다. */
  const commentsOn = Boolean(saved) || (partyMock && trip.id !== "trip_draft");
  useEffect(() => {
    if (!localNotes) return; // 저장한 여행은 메모가 DB 에 있다
    let raw: string | null;
    try {
      raw = localStorage.getItem(noteStorageKey);
    } catch {
      return; // 저장소를 못 쓰는 브라우저(차단·사생활 모드) — 원래 메모로 둔다
    }
    const { notes } = readSavedNotes(raw);
    setTrip((current) => ({
      ...current,
      days: current.days.map((day) => ({
        ...day,
        stops: applySavedNotes(day.stops, notes),
      })),
    }));
  }, [noteStorageKey, localNotes]);
  // 여행 만들기 달력에서 적은 "시간 + 장소" → 초안 여행의 빈 Day 에 시간 순서로 담는다(modules/trip/draftPlans.ts).
  //   초안(trip_draft)에서만. 저장한 여행은 DB 가 진실이다. 첫 그림 뒤에 읽는 이유는 메모 effect 와 같다(hydration).
  //
  //   📈 2026-11-17 — 초안은 열리자마자 **이 폰의 내 여행**이 된다(폰+서버 같이). 계획을 담은 여행을 폰에 저장하고
  //   /trip/local/<id> 로 옮긴다 → 새로고침해도 남고 마이페이지 "내 여행"에 보인다. 저장이 막힌 브라우저면 예전처럼
  //   이 화면에서만 편집한다(아래 안내 문구가 그대로 "새로고침하면 처음 상태").
  const promoted = useRef(false);
  const inPhoneFrameHost = usePhoneFrameHost();
  useEffect(() => {
    // 개발 모드(StrictMode)는 effect 를 두 번 돌린다 — 여행이 둘 생기지 않게 한 번만
    if (initialTrip.id !== "trip_draft" || promoted.current) return;
    // 넓은 창의 데모: 이 화면은 곧 걷어지고 폰 틀(iframe) 안에 같은 주소가 다시 뜬다 — 저장은 틀 안 화면이 한다.
    //   여기서도 저장하면 여행이 둘 생기고, 계획(sessionStorage)도 먼저 저장한 쪽이 지워 버린다(2026-11-19 QA).
    if (inPhoneFrameHost && framesThisWindow()) return;
    promoted.current = true;
    let plans: DraftPlan[] = [];
    try {
      plans = readDraftPlans(sessionStorage, initialTrip.startDate, initialTrip.endDate, initialTrip.base);
    } catch {
      /* 계획 없이 */
    }
    const planned = plans.length > 0 ? applyDraftPlans(initialTrip, plans, me) : initialTrip;
    const id = newLocalId();
    let result: WriteResult = { ok: false, reason: "blocked" };
    try {
      result = writeLocalTrip(localStorage, id, { ...planned, id }, null);
    } catch {
      /* localStorage 자체가 막힘 */
    }
    if (result.ok) {
      // 계획은 이 여행에 담겼다 — 같은 기간·여행지로 새 여행을 만들 때 옛 계획이 또 들어가지 않게 지운다
      try {
        sessionStorage.removeItem(DRAFT_PLANS_KEY);
      } catch {
        /* 못 지워도 여행은 저장됐다 */
      }
      const path = `/trip/local/${id}`;
      if (!replaceTopIfFramed(path)) router.replace(path);
      return;
    }
    setDraftSaveFail(result.reason);
    if (plans.length > 0) setTrip(planned);
    // 처음 한 번만 — 그 뒤 편집은 화면 상태가 진실이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 이 폰 자동 저장 — 고칠 때마다 잠깐(300ms) 모았다가 쓴다. 창을 숨기거나 닫을 때·화면을 떠날 때는 바로 쓴다.
  //   rev 가 어긋나면(다른 탭이 먼저 고침) 덮어쓰지 않고 멈춘다(localTrips.ts ②).
  const flushLocal = useCallback(() => {
    const next = pendingLocal.current;
    if (!local || !next || localStopped.current) return;
    pendingLocal.current = null;
    let result: WriteResult;
    try {
      result = writeLocalTrip(localStorage, local.id, next, localRev.current);
    } catch {
      result = { ok: false, reason: "blocked" };
    }
    if (result.ok) {
      localRev.current = result.rev;
      setLocalState("saved");
    } else {
      // 용량이 찬 건 지우고 다시 시도할 수 있게 멈추지 않는다. 충돌·공유됨은 멈춘다(덮어쓰면 안 된다).
      if (result.reason !== "full") localStopped.current = true;
      setLocalState(result.reason);
    }
  }, [local]);
  const firstLocalRender = useRef(true);
  useEffect(() => {
    if (!local) return;
    // 처음 그림은 방금 읽은 값 그대로라 쓸 필요가 없다
    if (firstLocalRender.current) {
      firstLocalRender.current = false;
      return;
    }
    pendingLocal.current = trip;
    const timer = window.setTimeout(flushLocal, 300);
    return () => window.clearTimeout(timer);
  }, [trip, local, flushLocal]);
  useEffect(() => {
    if (!local) return;
    const onHide = () => {
      if (document.visibilityState === "hidden") flushLocal();
    };
    window.addEventListener("pagehide", flushLocal);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flushLocal);
      document.removeEventListener("visibilitychange", onHide);
      flushLocal(); // 화면을 떠날 때(라우트 이동) 남은 것
    };
  }, [local, flushLocal]);
  const [selection, setSelection] = useState<DaySelection>(
    initialTrip.days[0]?.id ?? ALL_DAYS,
  );
  const [highlightedStopId, setHighlightedStopId] = useState<string | null>(null);
  /**
   * 지금 탭. (v3-G) 편집 상태(trip·되돌리기·시트)는 전부 이 컴포넌트에 있고 탭은 **보이는 화면만** 고른다 —
   *   탭을 오가도 고친 내용·미저장 표시가 그대로 남는다.
   * 주소에도 남긴다(pushState) → 폰 뒤로가기로 이전 탭, 새로고침해도 그 탭.
   */
  const [tab, setTab] = useState<TripTab>(initialTab);
  function changeTab(next: TripTab) {
    if (next === tab) return;
    setTab(next);
    const { pathname, search } = window.location;
    window.history.pushState(null, "", `${pathname}${searchWithTab(search, next)}`);
    window.scrollTo({ top: 0 });
  }
  useEffect(() => {
    // 뒤로·앞으로 가기 — 주소의 tab 으로 화면을 맞춘다.
    const onPop = () => setTab(parseTripTab(new URLSearchParams(window.location.search).get("tab") ?? undefined));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  /** 직전 순서변경에서 DB에 써야 했던 행 수 — "한 줄만 쓴다"를 눈으로 확인하기 위한 표시. */
  const [lastWriteCount, setLastWriteCount] = useState<number | null>(null);
  /**
   * "🧭 최단거리로 정리" 결과 안내 + 되돌리기 1회. (v3-A)
   * `applied` 는 정리 직후 그 Day 의 stops **배열 자체**다. 그 뒤 그 Day 를 조금이라도 고치면
   *   (지우기·담기·투표·메모·드래그) 배열이 새로 만들어져 같지 않게 되고 → 되돌리기가 저절로 꺼진다.
   *   되돌리기가 그 사이의 편집까지 지워 버리지 않게 하는 장치다. 저장할 때는 따로 지운다.
   */
  const [tidy, setTidy] = useState<
    | { dayId: string; kind: "changed"; prev: Stop[]; applied: Stop[]; beforeM: number; afterM: number }
    | { dayId: string; kind: "already"; applied: Stop[] }
    | null
  >(null);
  /**
   * 추천 받기(v3-H). 시트를 연 Day · 찾는 중 · 시트 안 한 줄 안내 · Day 아래 한 줄 안내(샘플 후보 등).
   */
  const [recommendDayId, setRecommendDayId] = useState<string | null>(null);
  const [recBusy, setRecBusy] = useState(false);
  const [recNotice, setRecNotice] = useState<string | null>(null);
  const [recInfo, setRecInfo] = useState<{ dayId: string; text: string } | null>(null);
  /** 루트 추천 결과 안내 + 되돌리기 1회 — tidy 와 같은 방식(그 Day 배열이 그대로일 때만 되돌린다). */
  const [fill, setFill] = useState<{
    dayId: string;
    prev: Stop[];
    applied: Stop[];
    count: number;
    missing: number;
    sampleReason: string | null;
  } | null>(null);
  /**
   * 주변 검색 결과 캐시 — 같은 동네(약 100m 격자)면 다시 부르지 않는다. "다른 곳 하나 더"가 공짜가 된다.
   * 샘플(검색 실패)은 넣지 않는다 — 잠깐 실패한 것이 이 화면 내내 샘플로 굳으면 안 된다.
   */
  const candidateCache = useRef(new Map<string, CandidatesByCategory>());
  /** await 뒤에는 화면 값이 바뀌었을 수 있다 → 최신 trip 은 여기서 읽는다. */
  const tripRef = useRef(trip);
  tripRef.current = trip;
  /** 응답이 왔을 때 시트가 아직 그 Day 로 열려 있는지 — 닫은 뒤 도착한 결과는 버린다(Codex H 치명). */
  const recommendDayIdRef = useRef(recommendDayId);
  recommendDayIdRef.current = recommendDayId;
  /**
   * 추천 요청 세대. 시트를 열거나 닫을 때, 새 요청을 보낼 때마다 1씩 오른다.
   * 응답이 왔을 때 세대가 다르면 버린다 — Day id 만 비교하면 "A 시트 요청 → 닫기 → A 다시 열기 → 옛 응답"이
   *   통과해 지금 루트를 덮는다(Codex H 재검증 치명). busy 도 ref 로 — state 는 같은 렌더 안 연타를 못 막는다.
   */
  const recGenRef = useRef(0);
  const recBusyRef = useRef(false);
  function openRecommend(dayId: string | null) {
    recGenRef.current += 1;
    // 열고 닫으면 기다리던 요청은 무효 — busy 도 풀어 새 요청을 바로 받는다(옛 요청의 finally 는 세대를 보고 건드리지 않는다)
    recBusyRef.current = false;
    setRecBusy(false);
    setRecNotice(null);
    setRecommendDayId(dayId);
  }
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
  /**
   * 커뮤니티에 올리기 시트(2026-11-17). 올린 뒤 목록을 다시 부르도록 숫자를 하나 올린다.
   * 저장 없이 **지금 루트를 바로** 올린다(오너). 여행을 만든 사람(주최자)만 — 일행의 여행을 남이 공개하지 않게.
   */
  const [shareOpen, setShareOpen] = useState(false);
  /**
   * 구르미 말풍선 위에 뜨는 이름 — 내 닉네임(2026-11-17 오너: "구르미 말고 내 닉네임이 뜨게").
   * 일행으로 참여했으면 그 이름, 아니면 마이페이지에 저장한 닉네임. 둘 다 없으면 "구르미".
   * 기기 저장소라 첫 그림 뒤에 읽는다(서버 그림과 어긋나지 않게).
   */
  const [myName, setMyName] = useState<string | null>(displayName ?? null);
  useEffect(() => {
    // 참여 이름이 바뀌면 그 이름을 따른다(Codex 검증 — 처음 값에 머물렀다)
    if (displayName) {
      setMyName(displayName);
      return;
    }
    try {
      const nick = readNickname(localStorage);
      if (nick) setMyName(nick);
    } catch {
      /* 저장소가 막힌 브라우저 */
    }
  }, [displayName]);
  const [communityReload, setCommunityReload] = useState(0);
  /** 내 구르미 모양·색 — 일행 목록의 내 자리에서 정한다(일행 시트에서 바꾸면 여기도 바뀐다). */
  const [myGurumi, setMyGurumi] = useState<GurumiStyle | undefined>(() => {
    const i = members.findIndex((m) => sameActor(m.actor, me));
    return i >= 0 ? gurumiOf(members[i].gurumi, i) : undefined;
  });
  /**
   * 상세 시트를 열어 둔 방문지 id. null 이면 닫힘. (V6-b)
   * 방문지 **객체**가 아니라 id 를 담는 이유: 시트 안에서 투표·메모를 고치면 trip 이
   *   새로 만들어지는데, 객체를 담아 두면 시트는 **고치기 전 값**을 계속 들고 있게 된다.
   */
  const [detailStopId, setDetailStopId] = useState<string | null>(null);
  /**
   * 이동수단. (V6-a) 여행 전체에 하나만 둔다 — Day마다 다르게 두면
   * "Day2는 왜 차로 나오지?" 를 매번 확인해야 한다.
   */
  const [travelMode, setTravelMode] = useState<TravelMode>(DEFAULT_TRAVEL_MODE);
  /**
   * 추천 받기 반경(m). (2026-11-17 오너: 거리 고르기 + 뚜벅이/자차)
   * 이동수단은 위 travelMode 를 그대로 쓴다 — 추천 시트에서 자차를 고르면 일정 이동시간도 차 기준이 된다.
   * 반경은 이동수단마다 목록이 달라서, 수단을 바꿀 때 그 목록에 없는 값이면 기본값으로 돌린다(changeTravelMode).
   */
  const [recRadiusM, setRecRadiusM] = useState<number>(DEFAULT_RADIUS[DEFAULT_TRAVEL_MODE]);
  function changeTravelMode(mode: TravelMode) {
    setTravelMode(mode);
    setRecRadiusM((r) => radiusForMode(mode, r));
  }
  /**
   * 방금 장소를 담은 시각. (G1) 동행 캐릭터가 **사용자가 방금 한 행동**에 반응하는 근거다.
   * 숫자(시각)를 들고 있는 이유: 연달아 담아도 매번 다시 반응해야 하므로,
   * boolean 이면 두 번째 담기에서 상태가 안 바뀌어 반응이 안 나온다.
   */
  const [addedAt, setAddedAt] = useState<number | null>(null);
  const [clearedDays, setClearedDays] = useState<string[]>([]);
  const [fedDays, setFedDays] = useState<string[]>([]);

  const showingAll = selection === ALL_DAYS;
  /** 지금 화면에 보이는 Day들. 전체 보기면 전부. */
  const visibleDays: Day[] = showingAll
    ? trip.days
    : trip.days.filter((d) => d.id === selection);
  const gameDay = showingAll ? null : visibleDays[0];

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

  /**
   * 실제 이동시간 — 보이는 Day마다 **1콜**. (V6-a)
   * 키가 없거나 거부돼도 아무 일도 일어나지 않는다 → 아래 구간은 추정치로 남는다.
   */
  const travelDays = useMemo(
    () =>
      visibleDays.map((d) => ({
        dayId: d.id,
        points: routePoints(d.stops, trip.base),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleDays, trip.base],
  );
  const travel = useTripTravel(travelDays, travelMode);

  /** Day별 구간 — 추정치를 만들고, 받아 온 실측이 있으면 그 위에 덮는다. */
  const legsByDay = useMemo(() => {
    const map = new Map<string, RouteLeg[]>();
    for (const d of visibleDays) {
      map.set(
        d.id,
        applyMeasuredLegs(
          routeLegs(d.stops, trip.base, travelMode),
          travel.byDay.get(d.id),
        ),
      );
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleDays, trip.base, travelMode, travel.byDay]);

  /** 보이는 Day들의 이동 합계(거리 + 시간). 구간이 없으면 null. */
  const travelTotal = useMemo(
    () => sumLegs(visibleDays.flatMap((d) => legsByDay.get(d.id) ?? [])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleDays, legsByDay],
  );

  /**
   * 방금 담은 반응이 아직 살아 있는가. (G1)
   * 2.4초만 유지한다 — 더 길면 "담았다"가 아니라 "원래 저 표정"이 돼 버린다.
   */
  const [justAdded, setJustAdded] = useState(false);
  useEffect(() => {
    if (addedAt == null) return;
    setJustAdded(true);
    const t = setTimeout(() => setJustAdded(false), 2400);
    return () => clearTimeout(t);
  }, [addedAt]);

  // 날씨 — 키가 없거나 실패해도 화면은 그대로 동작한다(조용히 비운다)
  const tripDates = useMemo(
    () => trip.days.map((d) => d.date).filter((d): d is string => Boolean(d)),
    [trip.days],
  );
  const weather = useWeather(trip.base, tripDates);

  /**
   * 화면 분위기는 "지금 보고 있는 날"을 따른다. 전체 보기면 첫날 기준.
   * `skyPreview` 가 있으면 그게 이긴다 — 확인용 장치이므로 명시한 값이 가장 세다(`?as=` 와 같은 태도).
   */
  const sceneCondition =
    skyPreview ??
    ((visibleDays[0]?.date
      ? weather.byDate.get(visibleDays[0].date)?.condition
      : null) ??
      null);

  /**
   * 동행 캐릭터의 기분. (G1 — 게임화 1차 시험)
   * 규칙은 전부 `modules/companion/mood.ts` 에 있고 여기서는 **재료만 모은다**.
   */
  const companion = useMemo(() => {
    const today = todayLocal();
    const until = dayDiff(today, trip.startDate);
    const afterEnd = dayDiff(trip.endDate, today);
    return companionView({
      daysUntilStart: until,
      // 끝난 날 당일(0)은 아직 "여행 중"으로 둔다 — 그날 저녁까지는 여행이다.
      daysSinceEnd: afterEnd != null && afterEnd > 0 ? afterEnd : null,
      condition: sceneCondition,
      stopCount: allStops.length,
      justAdded,
    });
  }, [trip.startDate, trip.endDate, sceneCondition, allStops.length, justAdded]);

  /** 이 여행의 지역 아이템(구르미 가방). 지역은 기준 위치 좌표로 정한다. */
  const souvenirInfo = useMemo(() => {
    const today = todayLocal();
    const until = dayDiff(today, trip.startDate);
    const afterEnd = dayDiff(trip.endDate, today);
    return {
      current: souvenirFor(trip.base),
      unlocked: souvenirUnlocked(until),
      travelling: isTravelling(until, afterEnd),
      // 같은 여행을 두 번 세지 않는 키 = **출발일**(지역별로 따로 센다).
      //   기록 키·저장 id 로 세면 저장하는 순간(초안 키 → uuid)이나 제목을 고칠 때 같은 여행이 ×2 가 된다(Codex 검증).
      //   출발일은 저장·제목 변경에도 그대로이고, 같은 지역에 같은 날 떠나는 여행은 사실상 같은 여행이다.
      //   샘플 여행은 날짜가 매일 오늘로 옮겨지므로(데모 페이지) 고정 키로 센다 — 안 그러면 날마다 ×N 이 된다.
      tripKey: recordKey === "sample" ? "sample" : souvenirTripKey(`start:${trip.startDate}`),
    };
  }, [trip.startDate, trip.endDate, trip.base, recordKey]);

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

  /** 🧭 최단거리로 정리 — 제안 없이 바로 바꾼다(오너 결정 2026-11-16). 직선거리 기준. */
  function handleTidy(dayId: string) {
    if (!can(role, "stop:reorder")) return;
    const day = trip.days.find((d) => d.id === dayId);
    if (!day) return;
    const result = optimizeOrder(day.stops, trip.base);
    if (!result.changed) {
      setTidy({ dayId, kind: "already", applied: day.stops });
      return;
    }
    updateStops(dayId, result.stops);
    setLastWriteCount(result.stops.length);
    setTidy({
      dayId,
      kind: "changed",
      prev: day.stops,
      applied: result.stops,
      beforeM: result.beforeM,
      afterM: result.afterM,
    });
  }

  /** 정리 직후 그대로일 때만 원래 순서로 돌린다. */
  function handleUndoTidy() {
    if (!tidy || tidy.kind !== "changed") return;
    if (!can(role, "stop:reorder")) return;
    const day = trip.days.find((d) => d.id === tidy.dayId);
    if (!day || day.stops !== tidy.applied) {
      setTidy(null);
      return;
    }
    updateStops(tidy.dayId, tidy.prev);
    setTidy(null);
  }

  /**
   * 주변 후보(밥·카페·놀거리) 불러오기 — `/api/places/nearby` 한 번 = Google 3콜(분류별), 캐시 적중이면 0.
   * 키가 없거나(503) 실패하면 **샘플 후보**로 돌린다(오류 대신 빈 상태 원칙) — 화면에 이유를 적는다.
   * maxResults 는 늘 20: 서버 캐시 키에 maxResults 가 없어서, 들쭉날쭉하면 적게 받은 결과가 캐시된다(Codex 0-4).
   */
  async function loadCandidates(
    center: LatLng,
    radiusM: number,
  ): Promise<{ cands: CandidatesByCategory; sampleReason: string | null }> {
    // 반경도 키에 넣는다 — 1km 로 받은 후보를 10km 요청에 다시 쓰면 넓게 찾은 게 아니다
    const key = `${center.lat.toFixed(3)},${center.lng.toFixed(3)},${radiusM}`;
    const hit = candidateCache.current.get(key);
    if (hit) return { cands: hit, sampleReason: null };
    try {
      const res = await fetch("/api/places/nearby", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ center, radiusM, maxResults: 20 }),
      });
      if (res.ok) {
        const data = (await res.json()) as { places?: Partial<CandidatesByCategory> };
        const cands: CandidatesByCategory = {
          restaurant: data.places?.restaurant ?? [],
          cafe: data.places?.cafe ?? [],
          activity: data.places?.activity ?? [],
        };
        candidateCache.current.set(key, cands);
        return { cands, sampleReason: null };
      }
      return {
        cands: sampleCandidates(center, radiusM),
        sampleReason:
          res.status === 503
            ? "장소 검색 키가 없어 샘플 후보예요"
            : res.status === 429
              ? "요청이 많아 잠시 샘플 후보예요"
              : "장소 검색이 안 돼 샘플 후보예요",
      };
    } catch {
      return { cands: sampleCandidates(center, radiusM), sampleReason: "연결이 안 돼 샘플 후보예요" };
    }
  }

  /** 🍚/☕/🎡/🎲 — 한 곳을 골라 그 Day 맨 뒤에 담는다. 기준은 그 Day 마지막 장소, 없으면 숙소. */
  async function handlePick(dayId: string, kind: PickKind) {
    if (!can(role, "stop:add") || recBusyRef.current) return;
    const day = tripRef.current.days.find((d) => d.id === dayId);
    if (!day) return;
    const from = sortStops([...day.stops]).at(-1)?.place.location ?? tripRef.current.base;
    if (!from) {
      setRecNotice("기준 위치(숙소)가 없어 추천할 수 없어요");
      return;
    }
    recBusyRef.current = true;
    const gen = ++recGenRef.current;
    // 누른 순간의 반경 — 기다리는 동안 바꿔도 이 요청은 이 반경으로 고른다
    const radiusM = recRadiusM;
    setRecBusy(true);
    setRecNotice(null);
    try {
      const { cands, sampleReason } = await loadCandidates(from, radiusM);
      // 기다리는 사이 시트를 닫았거나(다시 열었거나) 다른 Day 로 바꿨으면 담지 않는다
      if (recGenRef.current !== gen || recommendDayIdRef.current !== dayId) return;
      const latest = tripRef.current.days.find((d) => d.id === dayId);
      if (!latest) return;
      // 맨 뒤에 **더하기만** 한다 — 그 사이 누가 담은 곳도 그대로 남는다(최신 stops 기준)
      const pick = pickOne(cands, kind, from, excludeFrom(latest.stops), Math.random, radiusM);
      if (!pick) {
        setRecNotice(
          kind === "random" ? "근처에 더 고를 후보가 없어요" : "근처에 더 고를 후보가 없어요 — 다른 분류를 골라 보세요",
        );
        return;
      }
      updateStops(dayId, [
        ...latest.stops,
        stopFromRecommended({ dayId, sortKey: nextSortKey(latest.stops), place: pick.place, addedBy: me }),
      ]);
      setAddedAt(Date.now());
      setRecInfo(sampleReason ? { dayId, text: sampleReason } : null);
      openRecommend(null);
    } finally {
      // 시트를 닫았다 열어 세대가 바뀌었으면 지금 busy 는 새 요청 것이다 — 건드리지 않는다
      if (recGenRef.current === gen) {
        recBusyRef.current = false;
        setRecBusy(false);
      }
    }
  }

  /**
   * 이 Day 루트 추천 — 숙소 근처에서 밥·놀거리·카페·놀거리·밥을 가까운 곳끼리 이어 채운다.
   * 장소가 있던 Day 는 **바꾼다**(시트에서 한 번 물은 뒤) → 지우는 일이라 주최자만(stop:delete).
   */
  async function handleAutoFill(dayId: string) {
    if (!can(role, "stop:add") || recBusyRef.current) return;
    const day = tripRef.current.days.find((d) => d.id === dayId);
    if (!day) return;
    if (day.stops.length > 0 && !can(role, "stop:delete")) {
      setRecNotice("담긴 장소를 바꾸는 건 주최자만 할 수 있어요");
      return;
    }
    const start = tripRef.current.base ?? sortStops([...day.stops])[0]?.place.location;
    if (!start) {
      setRecNotice("기준 위치(숙소)가 없어 추천할 수 없어요");
      return;
    }
    // 시트에서 "바꿀까요?"를 물은 그 장소들 — 기다리는 사이 이 Day 가 바뀌면 덮어쓰지 않는다(Codex H 치명)
    const asked = day.stops;
    recBusyRef.current = true;
    const gen = ++recGenRef.current;
    const radiusM = recRadiusM;
    setRecBusy(true);
    setRecNotice(null);
    try {
      const { cands, sampleReason } = await loadCandidates(start, radiusM);
      // 시트를 닫았거나 다시 열었으면(세대가 바뀜) 버린다
      if (recGenRef.current !== gen || recommendDayIdRef.current !== dayId) return;
      const current = tripRef.current;
      const latest = current.days.find((d) => d.id === dayId);
      if (!latest) return;
      if (latest.stops !== asked) {
        setRecNotice("기다리는 사이 이 Day 가 바뀌었어요. 다시 눌러 주세요");
        return;
      }
      if (latest.stops.length > 0 && !can(role, "stop:delete")) return;
      // 다른 Day 에 이미 있는 곳은 빼고 채운다 — 같은 곳을 이틀 가지 않게
      const others = current.days.filter((d) => d.id !== dayId).flatMap((d) => d.stops);
      const result = autoFillDay(cands, start, excludeFrom(others), undefined, radiusM);
      if (result.picks.length === 0) {
        setRecNotice("근처에 추천할 장소를 찾지 못했어요");
        return;
      }
      const keys = reindex(result.picks.length);
      const next = result.picks.map((p, i) =>
        stopFromRecommended({ dayId, sortKey: keys[i], place: p.place, addedBy: me }),
      );
      updateStops(dayId, next);
      setFill({
        dayId,
        prev: latest.stops,
        applied: next,
        count: next.length,
        missing: result.missing,
        sampleReason,
      });
      setRecInfo(null);
      setAddedAt(Date.now());
      openRecommend(null);
    } finally {
      // 시트를 닫았다 열어 세대가 바뀌었으면 지금 busy 는 새 요청 것이다 — 건드리지 않는다
      if (recGenRef.current === gen) {
        recBusyRef.current = false;
        setRecBusy(false);
      }
    }
  }

  /** 루트 추천 직후 그대로일 때만 원래 장소로 돌린다. */
  function handleUndoFill() {
    if (!fill || !can(role, "stop:add")) return;
    const day = trip.days.find((d) => d.id === fill.dayId);
    if (day && day.stops === fill.applied) updateStops(fill.dayId, fill.prev);
    setFill(null);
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

  /**
   * 메모를 고친다. (V6-b — 상세 시트에서만 부른다)
   * 값은 이미 `normalizeNote` 를 거친 것이라 여기서는 그대로 넣는다.
   */
  function handleNote(dayId: string, stopId: string, note: string | null): NoteSaveResult {
    if (!can(role, "stop:note")) return "denied";
    const day = trip.days.find((d) => d.id === dayId);
    if (!day) return "failed";
    let recovered = false;
    // 저장한 여행: 화면 값만 바꾸고 "💾 저장"으로 DB 에 보낸다.
    if (!localNotes) {
      updateStops(dayId, day.stops.map((s) => (s.id === stopId ? { ...s, note } : s)));
      return "saved";
    }
    try {
      const { serialized, backup } = nextSavedNotes(
        localStorage.getItem(noteStorageKey),
        stopId,
        note,
      );
      // 손상된 원본은 지우기 전에 한 번 옮겨 둔다(이미 보관본이 있으면 그대로 둔다).
      if (backup != null) {
        const backupKey = noteBackupKey(recordKey);
        if (localStorage.getItem(backupKey) == null) localStorage.setItem(backupKey, backup);
        recovered = true;
      }
      localStorage.setItem(noteStorageKey, serialized);
    } catch {
      return "failed"; // 용량 초과·저장 차단 — 화면 값도 바꾸지 않는다(저장된 척하지 않게)
    }
    updateStops(
      dayId,
      day.stops.map((s) => (s.id === stopId ? { ...s, note } : s)),
    );
    return recovered ? "recovered" : "saved";
  }

  /**
   * 상세 시트가 가리키는 방문지 — **지금 trip 에서 다시 찾는다.**
   *   시트 안에서 투표·메모를 고치면 여기서 새 값이 나온다(id 만 들고 있는 이유).
   *   방금 삭제된 경우에는 못 찾으므로 시트가 저절로 닫힌다 — 유령 시트가 남지 않는다.
   */
  const detailTarget = detailStopId
    ? (() => {
        for (const day of trip.days) {
          const stop = day.stops.find((st) => st.id === detailStopId);
          if (stop) return { day, stop };
        }
        return null;
      })()
    : null;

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
    setAddedAt(Date.now());
  }

  /** 저장한 다른 여행에서 가져온 장소 담기. 시트는 닫지 않는다(여러 곳을 연달아 담는다). */
  function handleImport(dayId: string, place: ImportablePlace) {
    if (!can(role, "stop:add")) return;
    // 연달아 누르면 화면이 새로 그려지기 전에 두 번 올 수 있다 → **최신 상태 위에서** 보고,
    //   그 Day 에 이미 있는 장소면 담지 않는다(가져오기는 같은 곳을 두 번 담을 이유가 없다).
    setTrip((prev) => ({
      ...prev,
      days: prev.days.map((d) => {
        if (d.id !== dayId || d.stops.some((s) => s.place.placeId === place.placeId)) return d;
        return { ...d, stops: [...d.stops, stopFromImported({ dayId, sortKey: nextSortKey(d.stops), place, addedBy: me })] };
      }),
    }));
    setAddedAt(Date.now());
  }

  if (trip.days.length === 0) return null;

  /**
   * 표지로 되돌아가는 길. 주최자만 — 일행이 날짜를 바꾸면 남의 일정이
   * 통째로 흔들린다(기획서 §7-1). 권한이 없으면 뒤로가기 자체를 안 그린다.
   */
  // 이 폰의 여행도 날짜 수정으로 보내지 않는다 — 표지에서 다시 만들면 **새 여행이 하나 더** 생긴다(Codex 계획 검증)
  const canEditDates = can(role, "trip:dates") && !saved && !local;
  const backToCover = saved || local
    ? { href: "/me", label: "내 여행으로" }
    : canEditDates
      ? { href: `/trip/new?${editQuery}`, label: "여행지·날짜 수정으로" }
      : undefined;

  /** 갱신 저장 뒤 — 새로 담은 방문지가 받은 uuid 를 화면 상태에 반영한다. */
  function handleSaved(result: SaveResponse) {
    // 이 폰의 여행을 서버에 저장(공유)했다 — 그 뒤로는 서버 여행이 원본. 폰 사본은 더 고치지 않는다.
    if (local) {
      localStopped.current = true;
      try {
        markServerSaved(localStorage, local.id, result.id);
      } catch {
        /* 못 남겨도 서버 저장은 끝났다 */
      }
    }
    // 저장 뒤 되돌리면 "저장 전 상태"가 다시 만들어진다 — 되돌리기는 저장 전까지만.
    setTidy(null);
    setFill(null);
    setTrip((current) => applyIdMap(current, result));
    setDetailStopId((id) => (id ? (result.stopIds[id] ?? id) : id));
    setHighlightedStopId((id) => (id ? (result.stopIds[id] ?? id) : id));
  }

  /** 위 버튼줄 — 저장은 일정 탭에만, 일행 초대(주최자)는 일정·일행 탭에. (2026-11-18 오너) */
  const showSave = tab === "plan";
  // 초대 링크 관리는 주최자만 — 일행이 또 다른 일행을 부를 수 없다
  const showInvite = partyOn && can(role, "invite:manage") && (tab === "plan" || tab === "party");

  return (
    <>
      {/* 날씨 배경은 셸 **밖**에 둔다 — 화면 전환 중 transform 에 끌려다니면 안 된다.
          이유는 globals.css 의 화면 전환 주석에 적어 뒀다. */}

      <PageShell
        header={
          <AppHeader
            title={trip.title}
            subtitle={`${trip.startDate} ~ ${trip.endDate} · ${trip.days.length}일`}
            back={backToCover}
            // 초대받은 일행에게는 "2단계 중 2번째"가 아무 뜻이 없다 — 흐름을 거친 게 아니다.
            step={backToCover && !saved ? { current: 2, total: 2 } : undefined}
            // 내 정보는 아래 탭바에 있다(2026-11-18 오너) — 위아래 두 군데 두지 않는다
            hideProfile
          />
        }
      >
        <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-5 pb-safe lg:py-8">
          {/* 헤더 — 폰에서는 상단 고정 헤더가 이 일을 대신한다(제목·날짜·수정 모두).
              그래서 폰에서 남는 건 초대 버튼뿐이고, 그것마저 없는 권한(보기 전용)에서는
              아래 여백을 주지 않는다 — 안 보이는 것이 자리를 차지하면 안 된다. */}
          {/* 일행 목록은 **모든 권한**이 볼 수 있어서(MemberSheet 주석) 아래 버튼줄은
              언제나 자리가 있다 — V5-b 처럼 권한에 따라 여백을 지울 필요가 없어졌다. */}
          {/* 2026-11-18 오너: 저장은 일정 탭에만, 일행 초대는 저장 자리에 작게(일정·일행 탭).
              둘 다 없는 탭(커뮤니티)에서는 폰에서 이 줄을 통째로 숨긴다 — 빈 줄이 자리만 차지한다. */}
          <header
            className={`mb-4 flex-wrap items-start justify-between gap-3 ${showSave || showInvite ? "flex" : "hidden lg:flex"}`}
          >
            <div className="hidden lg:block">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
                <Plane aria-hidden size={12} strokeWidth={1.75} /> 함께 짜는 여행 루트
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
                {canEditDates && (
                  <Link
                    href={`/trip/new?${editQuery}`}
                    onClick={() => markDirection("back")}
                    className="btn-glass px-2.5 py-0.5 text-xs text-muted"
                  >
                    <Pencil aria-hidden size={12} strokeWidth={1.75} /> 여행지·날짜 수정
                  </Link>
                )}
              </p>
            </div>
            {/* 💾 저장은 일정 탭에만(2026-11-18 오너) — 고치는 곳이 일정이다. 고친 내용은 탭을 옮겨도 그대로 남는다.
                내 정보는 아래 탭바 맨 끝(2026-11-18) — 여기·헤더에는 두지 않는다. */}
            <div className="ml-auto flex items-center gap-2">
              {/* 일행 초대 — 주최자만. 일행 탭의 큰 버튼 대신 저장 옆에 작게(2026-11-18 오너) */}
              {showInvite && (
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="btn-glass px-3 py-2 text-xs"
                >
                  <UserPlus aria-hidden size={14} strokeWidth={1.75} /> 일행 초대
                </button>
              )}
              {/* 숨기기만 하고 내리지 않는다 — 내리면 "마지막 저장 상태"와 나가기 경고가 처음으로 돌아가
                  고친 일정이 저장된 것처럼 보였다(Codex 2c9695b). */}
              <div hidden={!showSave}>
                <SaveTripControl
                  trip={trip}
                  recordKey={recordKey}
                  role={role}
                  saved={saved}
                  onSaved={handleSaved}
                />
              </div>
            </div>
          </header>

          {/* 지금 무슨 권한으로 보고 있는지 — 못 하는 이유를 화면이 먼저 말한다 */}
          <RoleBanner
            role={role}
            displayName={displayName}
            // 권한 미리보기 링크에 **지금 탭**을 싣는다 — 서버가 만든 쿼리는 처음 연 탭이라
            //   탭을 바꾼 뒤 누르면 옛 탭으로 돌아갔다(Codex G 권장).
            preview={
              rolePreview && {
                ...rolePreview,
                query: searchWithTab(rolePreview.query, tab).replace(/^\?/, ""),
              }
            }
          />

          {/* Day 선택은 모든 탭이 같이 쓴다 — 일정에서 Day2 를 보다 지도로 가면 지도도 Day2. (Codex 0-4) */}
          {/* 커뮤니티 탭은 Day 와 상관이 없어 Day 선택을 숨긴다 */}
          {trip.days.length > 1 && tab !== "community" && <div className="pt-5">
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
          </div>}

          {/* ───────── 🟣 구르미 ─────────
              2026-11-17 오너: 일행 탭에서 일정 맨 위로. 일정 내용은 탭을 나가면 내리지만 구르미는
              **숨기기만** 한다 — 내리면 말풍선·반응이 탭을 오갈 때마다 처음으로 돌아간다(Codex 계획 검증). */}
          <div hidden={tab !== "plan"} className="mt-4">
              {/* 🧪 동행 캐릭터 (G1 시험). 아니다 싶으면 이 블록과 `components/trip/Companion.tsx`,
                  `modules/companion/` 을 지우면 끝난다 — 다른 기능은 이 캐릭터를 모른다. */}
              <Companion
                view={companion}
                name={myName ?? "구르미"}
                condition={sceneCondition}
                clearLabel={gameDay && gameDay.stops.length >= 2 && can(role, "stop:vote") && !clearedDays.includes(gameDay.id) ? `Day${gameDay.dayIndex} 루트 클리어` : undefined}
                onClear={() => { if (gameDay) setClearedDays((days) => [...days, gameDay.id]); }}
                foodAvailable={Boolean(gameDay && clearedDays.includes(gameDay.id) && !fedDays.includes(gameDay.id))}
                fed={Boolean(gameDay && fedDays.includes(gameDay.id))}
                onFeed={() => {
                  if (gameDay) setFedDays((days) => [...days, gameDay.id]);
                }}
                souvenir={souvenirInfo}
                gurumi={myGurumi}
              />
              {gameDay && gameDay.stops.length < 2 && can(role, "stop:vote") && (
                <p className="mt-2 text-center text-xs text-muted">방문지 2곳을 담으면 루트를 클리어할 수 있어요.</p>
              )}
              {showingAll && can(role, "stop:vote") && (
                <p className="mt-2 text-center text-xs text-muted">
                  Day 클리어 {clearedDays.length}/{trip.days.length} · 구르미 간식 {fedDays.length}/{trip.days.length} · Day를 선택해 진행하세요
                </p>
              )}
          </div>

          {/* ───────── 📋 일정 ───────── */}
          {tab === "plan" && (
            <>
              {/* 요약 */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="font-semibold text-ink">
                  {showingAll ? "전체 일정" : `Day${visibleDays[0]?.dayIndex}`} ·{" "}
                  {visibleStopCount}곳
                </span>
                {travelTotal && (
                  <span className="text-muted">
                    이동 {formatDuration(travelTotal.minutes)} ·{" "}
                    {formatDistance(travelTotal.distanceM)}
                    {/* 합계도 추정인지 실측인지 밝힌다. 왜 추정인지는 제목(툴팁)에 둔다 —
                        키가 없는 상태가 정상이므로 경고문을 상시로 띄울 일은 아니다. */}
                    {travelTotal.source === "estimate" && (
                      <span
                        className="text-muted-soft"
                        title={
                          travel.note ??
                          "직선거리로 어림한 값입니다. 경로 키를 넣으면 실제 경로로 바뀝니다."
                        }
                      >
                        {" "}
                        · 추정
                      </span>
                    )}
                  </span>
                )}
                {/* 이동수단 토글 — 요약 줄에 두는 이유: 바뀌는 값(이동 시간)이 바로 옆에 있다 */}
                {visibleStopCount > 0 && (
                  <TravelModeToggle mode={travelMode} onChange={changeTravelMode} />
                )}
                {!showingAll && visibleDays[0]?.date && (
                  <WeatherBadge weather={weather.byDate.get(visibleDays[0].date)} />
                )}
                {!showingAll && visibleDays[0]?.memo && (
                  <span className="inline-flex items-center gap-1 text-muted-soft">
                    <NotebookPen aria-hidden size={14} strokeWidth={1.5} /> {visibleDays[0].memo}
                  </span>
                )}
              </div>

              {weather.problem && (
                <p className="mt-2 text-xs text-muted-soft">
                  <CloudOff aria-hidden size={12} strokeWidth={1.75} className="mr-1 inline" />
                  날씨를 불러오지 못했어요 —{" "}
                  <span className="text-muted">{weather.problem}</span>
                </p>
              )}

              {/* 지도 + 목록을 한 화면에 — 폰은 위 지도·아래 목록, 넓은 화면은 나란히.
                  (2026-11-16 오너: "지도랑 일정은 같이 있어야") 핀을 누르면 목록에서 강조하고 상세 시트를 연다. */}
              <div className="mt-4 gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
                {/* 2026-11-18 오너: 지도가 아래 숙소 카드를 덮었다 — 지도 최소 높이(320)가 이 칸(260)보다 커서
                    칸 밖으로 넘쳤다. 칸의 최소 높이를 지도와 같게 맞춘다. */}
                <div className="h-[42svh] min-h-[320px] sm:h-[420px] lg:sticky lg:top-4 lg:h-[620px]">
                  <TripMap
                    base={trip.base}
                    groups={mapGroups}
                    highlightedStopId={highlightedStopId}
                    onMarkerClick={(stopId) => {
                      setHighlightedStopId(stopId);
                      setDetailStopId(stopId);
                    }}
                    // 🆕 지도 위에도 그날 날씨가 내린다(W4). 화면 배경과 같은 값을 쓴다 —
                    //    배경은 비인데 지도는 맑으면 둘 중 하나가 거짓말이 된다.
                    weather={sceneCondition}
                    // 전체 보기에서는 Day 가 여럿이라 "이 날"이 어느 날인지 모호하다 → 한마디를 끈다.
                    weatherQuip={!showingAll}
                  />
                </div>
                <div className="mt-4 lg:mt-0">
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

                    {can(role, "stop:reorder") && day.stops.length >= 2 && (
                      <TidyBar
                        onTidy={() => handleTidy(day.id)}
                        onUndo={handleUndoTidy}
                        // 정리한 뒤 이 Day 를 또 고쳤으면(배열이 바뀜) 안내째 숨긴다 —
                        //   남겨 두면 옛 거리가 지금 경로의 결과처럼 읽힌다. (Codex 검증 반영)
                        state={
                          tidy?.dayId !== day.id || day.stops !== tidy.applied
                            ? null
                            : tidy.kind === "already"
                              ? { kind: "already" }
                              : {
                                  kind: "changed",
                                  beforeM: tidy.beforeM,
                                  afterM: tidy.afterM,
                                  canUndo: true,
                                }
                        }
                      />
                    )}

                    {/* 루트 추천 결과 — 그 뒤 이 Day 를 또 고쳤으면 숨긴다(TidyBar 와 같은 규칙) */}
                    {fill?.dayId === day.id && day.stops === fill.applied && (
                      <AutoFillBar
                        count={fill.count}
                        missing={fill.missing}
                        sampleReason={fill.sampleReason}
                        onUndo={handleUndoFill}
                      />
                    )}

                    <StopList
                      stops={day.stops}
                      legs={legsByDay.get(day.id) ?? []}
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
                      onOpenDetail={setDetailStopId}
                    />

                    {/* 장소를 담을 수 없는 권한(보기 전용)에게는 버튼을 보여주지 않는다 */}
                    {can(role, "stop:add") ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openRecommend(day.id)}
                          className="btn-solid flex-1 px-4 py-3 text-sm"
                        >
                          <Sparkles aria-hidden size={16} strokeWidth={1.75} />
                          추천 받기{showingAll ? ` (Day${day.dayIndex})` : ""}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSearchDayId(day.id)}
                          className="btn-glass flex-1 px-4 py-3 text-sm"
                        >
                          <Search aria-hidden size={16} strokeWidth={1.5} />
                          직접 검색해서 추가
                        </button>
                      </div>
                    ) : (
                      <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-2.5 text-center text-xs text-muted-soft">
                        {denialReason(role, "stop:add")}
                      </p>
                    )}
                    {recInfo?.dayId === day.id && (
                      <p role="status" className="mt-2 text-center text-xs text-muted">
                        {recInfo.text} — 실제 가게가 아니에요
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

            </>
          )}

          {/* ───────── 👥 일행 (+ 📖 기록) ─────────
              2026-11-18 오너: "기록이랑 일행은 합쳐도" → 한 탭에 일행 목록·초대 → 일행 코멘트 → 여행 기록 순.
              이 탭은 **숨기기만** 하고 내리지 않는다 — 내리면 쓰다 만 기록·코멘트 초안과
              구르미 반응이 탭을 옮기는 순간 사라진다(Codex G 검증). 지도만 비용 때문에 내린다. */}
          <div hidden={tab !== "party"}>
              {/* 일행 목록 — 권한을 보지 않는다. 같이 짜는 사람이 누군지는
                  권한이 아니라 화면의 일부다(members 라우트 주석). */}
              {/* 2026-11-17 오너: 누르지 않아도 일행이 바로 보이게 — 목록을 탭 안에 펼치고, 아래에는 일행 초대만 */}
              {partyOn ? (
                <>
                  <MemberSheet
                    inline
                    tripId={trip.id}
                    role={role}
                    rolePreviewOn={!saved}
                    // 2026-11-18 오너: 일행 코멘트는 따로 카드가 아니라 사람 줄 아래에
                    commentsOn={commentsOn}
                    onGurumiChange={setMyGurumi}
                    stops={allStops}
                    onLeave={(path) => {
                      markDirection("back");
                      router.push(path);
                      // 서버 컴포넌트가 **쿠키 없는 상태로** 다시 판정하게 한다(JoinForm 과 같은 이유)
                      router.refresh();
                    }}
                  />
                  {/* 일행 초대 버튼은 위 저장 자리로 옮겼다(2026-11-18 오너: "저장 위치에 작게") */}
                </>
              ) : (
                <p className="mt-5 rounded-xl border border-dashed border-line px-3 py-2.5 text-center text-xs text-muted-soft">
                  여행을 저장하면 일행을 초대할 수 있어요.
                </p>
              )}
              <TravelJournal
                recordKey={recordKey}
                days={trip.days}
                selectedDayId={gameDay?.id ?? null}
                author={displayName ?? (role === "owner" ? "주최자" : "나")}
                canWrite={can(role, "stop:note")}
              />
          </div>

          {/* 저장 안내 — 일정·일행 탭 둘 다. 저장 버튼은 일정 탭에만 있어서, 일행 탭에서도
              "아직 저장 전"이라는 사실은 알려 준다(Codex 2c9695b). */}
          {(tab === "plan" || tab === "party") && (
            <>
              {!saved && !local && (
                <p
                  role={draftSaveFail ? "alert" : undefined}
                  className={`mt-6 text-center text-xs ${draftSaveFail ? "text-status-down" : "text-muted-soft"}`}
                >
                  <TriangleAlert aria-hidden size={12} strokeWidth={1.75} className="mr-1 inline" />
                  {draftSaveFail === "too_many"
                    ? "이 폰에 여행이 너무 많아 저장하지 못했어요. 마이페이지에서 안 쓰는 여행을 지워 주세요 — 지금은 새로고침하면 사라져요."
                    : draftSaveFail === "full"
                      ? "폰 저장 공간이 꽉 차서 저장하지 못했어요 — 지금은 새로고침하면 사라져요."
                      : draftSaveFail
                        ? "이 브라우저에서는 폰에 저장할 수 없어요(사생활 보호 모드 등) — 새로고침하면 사라져요."
                        : "저장하기 전에는 새로고침하면 처음 상태로 돌아갑니다."}
                </p>
              )}
              {!saved && local && (
                <p
                  role={localState === "saved" ? undefined : "alert"}
                  className={`mt-6 text-center text-xs ${localState === "saved" ? "text-muted-soft" : "text-status-down"}`}
                >
                  {localState === "saved"
                    ? "이 폰에 자동 저장돼요 · 일행과 같이 짜려면 일정 탭 위 저장을 눌러 주세요"
                    : localState === "conflict"
                      ? "다른 탭(창)에서 이 여행이 바뀌었어요. 새로고침하면 그 내용으로 이어서 고칠 수 있어요"
                      : localState === "shared"
                        ? "일행과 공유한 여행이에요. 내 여행에서 공유된 여행을 열어 주세요"
                        : localState === "full"
                          ? "폰 저장 공간이 꽉 차서 저장하지 못했어요. 안 쓰는 여행을 지워 주세요"
                          : "이 브라우저에서는 저장할 수 없어요(사생활 보호 모드 등)"}
                </p>
              )}
            </>
          )}

          {/* ───────── 🌐 커뮤니티 ─────────
              자리만 먼저 만들어 둔다(2026-11-16 오너). 올리기·둘러보기는 단계 F 에서 채운다 —
              그 전에 "아무것도 없음"이 고장처럼 보이지 않게 무엇이 올지 적어 둔다. */}
          {/* 2026-11-16 오너: 예시 데이터를 넣어 화면 모양부터. 진짜 올리기·가져오기는 단계 F. */}
          {tab === "community" && (
            <CommunityFeed
              reloadKey={communityReload}
              share={
                role !== "owner"
                  ? { reason: "여행을 만든 사람만 커뮤니티에 올릴 수 있어요" }
                  : { onOpen: () => setShareOpen(true) }
              }
            />
          )}

          {/* 화면 읽기 프로그램에 "지금 어느 화면인지" 알린다 — 탭을 바꾸면 맨 위로만 올라가고
              포커스는 탭바에 남으므로, 바뀐 걸 소리로도 알려 준다(Codex G 권장). */}
          <p className="sr-only" aria-live="polite">
            {TRIP_TABS.find((t) => t.id === tab)?.label} 화면
          </p>

          {/* 아래 탭바에 내용이 가리지 않게 */}
          {/* 떠 있는 탭바(최대 80px + 아래 12px + 기기 안전 여백)에 마지막 줄이 가리지 않게 */}
          <div aria-hidden className="h-32" />
        </div>
      </PageShell>

      {/* 아래 탭바 — position:fixed 라 셸 밖(아래 시트들과 같은 이유). 시트(z-50)가 탭바(z-40) 위에 뜬다. */}
      <TripTabBar
        tab={tab}
        onChange={changeTab}
        badges={{ party: partyOn ? members.length : 0 }}
      />

      {/* 초대 시트도 셸 **밖**이다 — position:fixed 가 전환 중 transform 안에 있으면
          화면 기준이 아니라 그 상자 기준이 돼서 시트가 비뚤게 뜬다(WeatherScene 과 같은 이유).
          권한을 한 번 더 보는 이유: 열어 두고 권한이 바뀌는 경로(V4의 서버 응답 재적용)가
          생겼을 때 여기가 마지막 방어선이다. */}
      {partyOn && inviteOpen && can(role, "invite:manage") && (
        <InviteSheet tripId={trip.id} onClose={() => setInviteOpen(false)} />
      )}

      {/* 일행 목록도 같은 이유로 셸 밖이다. 권한은 보지 않는다(모두 볼 수 있다).
          나간 뒤에는 홈으로 보낸다 — 방금 신원을 버린 사람에게 편집기를 계속
          보여주면 그 화면은 이미 남의 여행이다. */}


      {/* 상세 시트도 셸 밖이다(다른 시트와 같은 이유).
          권한은 보지 않는다 — **모두 볼 수 있다.** 안에서 할 수 있는 일(투표·메모·빼기)만
          각자 권한을 본다. 보기 전용에게 장소 설명을 숨길 이유가 없다. */}
      {detailTarget && (
        <StopDetailSheet
          key={detailTarget.stop.id}
          stop={detailTarget.stop}
          photoKey={photoStorageKey(recordKey, detailTarget.stop.id)}
          dayIndex={detailTarget.day.dayIndex}
          dayDate={detailTarget.day.date ?? ""}
          role={role}
          me={me}
          members={members}
          onVote={() => handleVote(detailTarget.day.id, detailTarget.stop.id)}
          onNote={(note) =>
            handleNote(detailTarget.day.id, detailTarget.stop.id, note)
          }
          onDelete={() =>
            handleDelete(detailTarget.day.id, detailTarget.stop.id)
          }
          onClose={() => setDetailStopId(null)}
        />
      )}

      {/* 커뮤니티 올리기 시트도 셸 밖. 주최자만. */}
      {shareOpen && role === "owner" && (
        <ShareRouteSheet
          defaultTitle={trip.title}
          route={routeForShare(trip.days)}
          authorName={(typeof window !== "undefined" && readNickname(localStorage)) || displayName || "익명"}
          onPosted={() => {
            setShareOpen(false);
            setCommunityReload((n) => n + 1);
          }}
          onClose={() => setShareOpen(false)}
        />
      )}

      {/* 추천 받기 시트도 셸 밖. 권한은 여기서도 한 번 더 본다. (v3-H) */}
      {recommendDayId && can(role, "stop:add") && (() => {
        const d = trip.days.find((x) => x.id === recommendDayId);
        return d ? (
          <RecommendSheet
            dayIndex={d.dayIndex}
            stopCount={d.stops.length}
            busy={recBusy}
            notice={recNotice}
            mode={travelMode}
            radiusM={recRadiusM}
            onModeChange={changeTravelMode}
            onRadiusChange={setRecRadiusM}
            onPick={(kind) => void handlePick(d.id, kind)}
            onAutoFill={() => void handleAutoFill(d.id)}
            onClose={() => openRecommend(null)}
          />
        ) : null;
      })()}

      {/* 검색 시트도 같은 이유로 셸 밖이다. 권한은 여기서도 한 번 더 본다. */}
      {searchDayId && can(role, "stop:add") && (
        <StopSearchSheet
          dayIndex={
            trip.days.find((d) => d.id === searchDayId)?.dayIndex ?? 1
          }
          onPick={(selection) => handleAddSearched(searchDayId, selection)}
          importFrom={{
            currentTripId: saved?.id ?? trip.id,
            existingPlaceIds: new Set(trip.days.find((d) => d.id === searchDayId)?.stops.map((s) => s.place.placeId) ?? []),
            onImport: (place) => handleImport(searchDayId, place),
            samples: !saved,
            base: trip.base,
          }}
          onClose={() => setSearchDayId(null)}
        />
      )}
    </>
  );
}
