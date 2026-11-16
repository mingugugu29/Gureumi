"use client";

// [여행루트] 여행 만들기(표지) — 여행지·날짜·제목. (V3-b)
//
// 아직 DB 저장이 없으므로 "만들기"는 입력값을 URL 쿼리에 실어 편집기로 넘긴다.
// V4에서 저장이 붙으면 이 핸들러만 "생성 API 호출 → /trip/{id} 이동"으로 바뀐다.
//
// 🆕 2026-11-02 오너 지시로 **분위기(무드) 선택 칸을 뺐다.** 물어보는 걸 줄여
//   "여행지와 날짜만 정하면 된다"는 안내문과 화면이 실제로 같아졌다.
//   데이터(`TripDraft.moodIds`)는 빈 배열로 남겨 둔다 — v1 추천 경로가 아직 그 값을 쓰고,
//   지금 타입까지 걷어내면 V4 전에 앱이 통째로 죽는다(체크포인트 §5 "추가 후 제거").
import { CalendarDays, MapPin, Plane } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LatLng } from "@/types";
import AddressSearch from "@/components/AddressSearch";
import AppHeader from "@/components/shell/AppHeader";
import PageShell from "@/components/shell/PageShell";
import TripCalendar from "./TripCalendar";
import ProfileButton from "@/components/shell/ProfileButton";
import DayPlanSheet from "./DayPlanSheet";
import {
  DRAFT_PLANS_KEY,
  readDraftPlans,
  saveDraftPlans,
  type DraftPlan,
} from "@/modules/trip/draftPlans";
import { markDirection } from "@/modules/shell/navDirection";
import {
  canCreate,
  draftToQuery,
  durationLabel,
  emptyDraft,
  nightsAndDays,
  shortPlaceName,
  suggestTitle,
  validateDraft,
  type TripDraft,
} from "@/modules/trip/draft";

export interface TripCreateFormProps {
  /** 기존 여행 정보를 고치러 들어온 경우의 초기값. */
  initialDraft?: TripDraft;
}

export default function TripCreateForm({ initialDraft }: TripCreateFormProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<TripDraft>(initialDraft ?? emptyDraft());
  /** 사용자가 제목을 직접 고쳤는지 — 고쳤으면 자동 제안으로 덮어쓰지 않는다. */
  const [titleTouched, setTitleTouched] = useState(
    Boolean(initialDraft?.title),
  );
  const [submitted, setSubmitted] = useState(false);

  const isEditing = Boolean(initialDraft);
  const suggested = suggestTitle(draft.placeName, draft.startDate, draft.endDate);
  const errors = validateDraft(draft);
  const ready = canCreate(draft);

  /** "1박2일" 같은 표현과 Day 개수. 날짜가 아직 유효하지 않으면 null. */
  const duration = useMemo(() => {
    if (!draft.startDate || !draft.endDate) return null;
    try {
      return {
        label: durationLabel(draft.startDate, draft.endDate),
        days: nightsAndDays(draft.startDate, draft.endDate).days,
      };
    } catch {
      return null;
    }
  }, [draft.startDate, draft.endDate]);

  /** 날짜별 "시간 + 장소" 계획 — 일정표를 만들 때 sessionStorage 로 편집기에 넘긴다(modules/trip/draftPlans.ts). */
  const [plans, setPlans] = useState<DraftPlan[]>([]);
  /** 일정 팝업을 연 날짜 */
  const [planDate, setPlanDate] = useState<string | null>(null);
  /** 오늘(이 기기 시간) — 달력에서 지난 날을 막는다. 서버 렌더와 어긋나지 않게 첫 그림 뒤에 정한다. */
  const [today, setToday] = useState("");
  useEffect(() => {
    const d = new Date();
    setToday(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
    try {
      // 고치러 들어왔으면 적어 둔 계획을 불러오고, 새로 만들면 지난 초안의 계획을 지운다(다른 여행에 섞이지 않게)
      if (initialDraft) setPlans(readDraftPlans(sessionStorage, initialDraft.startDate, initialDraft.endDate, initialDraft.base));
      else sessionStorage.removeItem(DRAFT_PLANS_KEY);
    } catch {
      /* 저장소를 못 쓰는 브라우저 — 계획 넘기기만 안 된다 */
    }
  }, [initialDraft]);

  /** 그 날짜가 몇 번째 Day 인지 */
  function dayIndexOf(iso: string): number {
    const [y1, m1, d1] = draft.startDate.split("-").map(Number);
    const [y2, m2, d2] = iso.split("-").map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000) + 1;
  }

  function patch(next: Partial<TripDraft>) {
    setDraft((prev) => ({ ...prev, ...next }));
  }

  function handlePlaceSelect(sel: {
    location: LatLng;
    formattedAddress: string;
    displayName?: string;
  }) {
    patch({
      base: sel.location,
      placeName: shortPlaceName(sel.formattedAddress, sel.displayName),
    });
  }

  /**
   * 고치러 들어온 경우 "뒤로"로 돌아갈 일정표 주소 — **처음 들고 온 값** 그대로다.
   * 지금 화면에서 고친 값(draft)이 아니라 initialDraft 를 쓰는 게 핵심이다:
   * 뒤로가기는 "고친 걸 버리고 돌아간다"는 뜻이어야 한다(반영은 아래 버튼이 한다).
   */
  const backToTripHref = useMemo(
    () =>
      initialDraft
        ? `/trip/demo?${draftToQuery(initialDraft).toString()}`
        : null,
    [initialDraft],
  );

  function handleSubmit() {
    setSubmitted(true);
    if (!ready) return;
    // 편집기는 흐름상 다음 칸이다 — 오른쪽에서 들어오게 방향을 남긴다.
    markDirection("forward");
    try {
      saveDraftPlans(sessionStorage, draft.startDate, draft.endDate, draft.base, plans);
    } catch {
      /* 저장소를 못 쓰면 계획 없이 넘어간다 */
    }
    router.push(`/trip/demo?${draftToQuery(draft).toString()}`);
  }

  return (
    <>
    <PageShell
      header={
        <AppHeader
          title={isEditing ? "여행 정보 수정" : "여행 만들기"}
          subtitle={duration?.label}
          // 🆕 홈에 입구가 생겼으니(2026-11-02) 표지도 더는 흐름의 첫 칸이 아니다.
          //    들어왔는데 나갈 길이 없으면 폰에서는 앱을 끄는 수밖에 없다.
          back={
            backToTripHref
              ? { href: backToTripHref, label: "고치지 않고 일정표로 돌아가기" }
              : { href: "/", label: "홈으로" }
          }
          // 수정하러 들어온 건 흐름이 아니라 되돌아온 것이다 — 단계를 세지 않는다.
          step={isEditing ? undefined : { current: 1, total: 2 }}
        />
      }
    >
      <div className="mx-auto w-full max-w-5xl px-4 pb-10 pt-5 lg:pt-10">
        <header className="relative mb-6">
          {/* 넓은 화면엔 상단 헤더가 없어 내 정보 버튼을 여기 둔다 */}
          <span className="absolute right-0 top-0 hidden lg:block">
            <ProfileButton />
          </span>
          <span className="hidden items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 lg:inline-flex">
            <Plane aria-hidden size={12} strokeWidth={1.75} className="mr-1 inline align-[-1px]" />함께 짜는 여행 루트
          </span>
          {/* 폰에서는 상단 헤더가 이미 "여행 만들기"라고 말하고 있다.
              그래서 여기서는 같은 말을 반복하지 않고 한 번 더 말을 건다. */}
          <h1 className="text-2xl font-bold tracking-tightish text-ink lg:mt-3 lg:text-4xl">
            {isEditing ? "무엇을 바꿀까요?" : "어디로 떠나세요?"}
          </h1>
          <p className="mt-2 text-sm text-muted">
            여행지와 날짜만 정하면 일정표가 만들어져요. 장소는 나중에 채우면 됩니다.
          </p>
        </header>

        <div className="mx-auto max-w-xl">
          {/* 입력 카드 */}
          <div className="glass-card p-5">
            {/* 1. 여행지 */}
            <AddressSearch
              label="여행지"
              hint="도시·동네·숙소 이름으로 검색하세요."
              onSelect={handlePlaceSelect}
            />
            {draft.base && (
              <p className="mt-2 rounded-xl bg-paper-soft px-3 py-2 text-xs text-muted">
                <MapPin aria-hidden size={13} strokeWidth={1.75} className="mr-1 inline align-[-2px]" />{draft.placeName || "지도에서 지정한 위치"}
                <span className="text-muted-soft">
                  {" "}
                  ({draft.base.lat.toFixed(5)}, {draft.base.lng.toFixed(5)})
                </span>
              </p>
            )}

            {/* 2. 날짜 — 달력에서 바로 기간을 고르고, 고른 날을 누르면 그날 일정 팝업 (2026-11-16 오너) */}
            <div className="mt-5">
              <p className="text-xs font-medium tracking-tightish text-muted">여행 날짜</p>
              {/* 오늘을 알기 전(서버 렌더·첫 그림)에는 달력을 그리지 않는다 — 어느 달을 펼칠지 모른다 */}
              <div className="mt-2 min-h-[22rem]">
                {today && <TripCalendar
                  range={{ start: draft.startDate, end: draft.endDate }}
                  onRangeChange={(r) => patch({ startDate: r.start, endDate: r.end })}
                  onOpenDay={setPlanDate}
                  planCount={(iso) => plans.filter((p) => p.date === iso).length}
                  today={today}
                />}
              </div>
              {duration && (
                <p className="mt-2 text-xs text-brand-700">
                  <CalendarDays aria-hidden size={13} strokeWidth={1.75} className="mr-1 inline align-[-2px]" />{duration.label} — 일정표가 Day {duration.days}개로 만들어져요
                </p>
              )}
            </div>

            {/* 3. 제목 */}
            <div className="mt-5">
              <label className="text-xs font-medium tracking-tightish text-muted">
                여행 이름{" "}
                <span className="text-muted-soft">(비워두면 자동으로 지어드려요)</span>
              </label>
              <input
                type="text"
                value={draft.title}
                placeholder={suggested || "예: 전주 1박2일"}
                onChange={(e) => {
                  setTitleTouched(true);
                  patch({ title: e.target.value });
                }}
                className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted-soft focus:border-brand-400"
              />
              {!titleTouched && suggested && (
                <p className="mt-1.5 text-xs text-muted-soft">
                  제안: <span className="text-ink-soft">{suggested}</span>
                </p>
              )}
            </div>

            {/* 오류 */}
            {submitted && errors.length > 0 && (
              <ul className="mt-4 space-y-1 rounded-xl bg-amber-50 dark:bg-amber-400/15 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                {errors.map((err) => (
                  <li key={err}>• {err}</li>
                ))}
              </ul>
            )}

            {/* 입력칸이 많아 폰에서는 스크롤이 길다 — 다음 칸으로 가는 문은 항상 보여야 한다.
                바로 만드는 건 .cta-bar(globals.css)다. 이유는 그쪽 주석에 적어 뒀다. */}
            <div className="cta-bar">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitted && !ready}
                className="w-full rounded-xl bg-ink px-4 py-3.5 text-sm font-semibold text-paper transition hover:bg-brand-600 disabled:opacity-40"
              >
                {isEditing ? "수정 반영하기" : "다음 — 일정표 만들기"}
              </button>
            </div>
          </div>

          {/* 지도는 뺐다(2026-11-16 오너: "기간 고를 때 지도는 없어도") — 여행지는 위 검색으로 정한다. */}
        </div>
      </div>
      </PageShell>

      {/* 그날 일정 팝업 — position:fixed 라 셸 밖(다른 시트들과 같은 이유) */}
      {planDate && (
        <DayPlanSheet
          date={planDate}
          dayIndex={dayIndexOf(planDate)}
          plans={plans}
          onAdd={(time, place) =>
            setPlans((prev) => [...prev, { id: crypto.randomUUID(), date: planDate, time, place }])
          }
          onRemove={(id) => setPlans((prev) => prev.filter((p) => p.id !== id))}
          onClose={() => setPlanDate(null)}
        />
      )}
    </>
  );
}
