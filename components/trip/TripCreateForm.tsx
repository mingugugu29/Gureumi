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
import { useMemo, useState } from "react";
import type { LatLng } from "@/types";
import AddressSearch from "@/components/AddressSearch";
import AppHeader from "@/components/shell/AppHeader";
import PageShell from "@/components/shell/PageShell";
import MapView from "@/modules/map/MapView";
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
    router.push(`/trip/demo?${draftToQuery(draft).toString()}`);
  }

  return (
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
        <header className="mb-6">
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

        <div className="gap-5 lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          {/* 입력 카드 */}
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-soft">
            {/* 1. 여행지 */}
            <AddressSearch
              label="여행지"
              hint="도시·동네·숙소 이름으로 검색하거나, 오른쪽 지도를 클릭하세요."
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

            {/* 2. 날짜 */}
            <div className="mt-5">
              <label className="text-xs font-medium tracking-tightish text-muted">
                여행 날짜
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="date"
                  value={draft.startDate}
                  onChange={(e) => {
                    const startDate = e.target.value;
                    // 시작일을 종료일보다 뒤로 옮기면 종료일을 같이 민다
                    const endDate =
                      draft.endDate && draft.endDate < startDate
                        ? startDate
                        : draft.endDate;
                    patch({ startDate, endDate });
                  }}
                  aria-label="시작일"
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-400"
                />
                <span className="shrink-0 text-muted-soft">~</span>
                <input
                  type="date"
                  value={draft.endDate}
                  min={draft.startDate || undefined}
                  onChange={(e) => patch({ endDate: e.target.value })}
                  aria-label="종료일"
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-400"
                />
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

          {/* 지도 — 클릭으로도 여행지 지정 */}
          <div className="mt-5 h-[380px] lg:mt-0 lg:h-[520px]">
            <MapView
              anchor={draft.base}
              radiusM={1500}
              onAnchorChange={(loc) =>
                patch({ base: loc, placeName: draft.placeName })
              }
            />
          </div>
        </div>
      </div>
    </PageShell>
  );
}
