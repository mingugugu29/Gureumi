// [여행루트] V3 루트 편집기 (목업 데이터).
//
// 표지(/trip/new)에서 넘어오면 그 여행지·날짜로 빈 일정표를 만든다.
// 쿼리가 없으면 샘플(전주 1박2일)을 보여준다.
// 실제 여행 라우트(/trip/[id])는 V4에서 Supabase 연동과 함께 만든다.
//
// V5-a: `?as=owner|editor|viewer` 로 **권한별 화면을 미리 볼 수 있다**.
//   ⚠️ 목업 전용 장치다. 실제 여행에서는 권한을 서버가 정한다 — 주소창으로 바꿀 수 있으면
//      그건 권한이 아니라 장식이다. 그래서 이 파라미터는 이 파일 밖으로 나가지 않는다.
//
// V5-c: 쿠키가 있으면 **진짜 신원**(초대 링크로 참여한 사람)으로 그린다.
//   우선순위는 `?as=` → 쿠키 → 목업 주최자다. 미리보기가 쿠키보다 센 이유:
//   주소에 손으로 적은 값이 가장 명시적이고, 보기 전용으로 참여한 브라우저에서
//   다른 권한 화면을 확인할 길이 남아 있어야 한다(그게 이 장치의 목적이다).
//   신원(누가 담았나·누가 투표했나)은 미리보기로 바뀌지 않는다 — 권한만 갈아끼운다.
//
// 🌧️ `?sky=rain|shower|snow|sleet|clear|partly|cloudy` 로 **연출을 미리 볼 수 있다**.
//   비 오는 날을 기다리지 않고 "비가 어떻게 보이나"를 확인하는 용도다.
//   **연출만** 바뀐다 — 날씨 배지·온도·강수확률은 예보 그대로다(scene.ts 주석).
import RouteEditor from "@/components/trip/RouteEditor";
import PhoneFrame from "@/components/shell/PhoneFrame";
import { queryToDraft } from "@/modules/trip/draft";
import { mockTripStartingOn, tripFromDraft } from "@/modules/trip/mock";
import { isTripRole } from "@/modules/party/permissions";
import { listMembers } from "@/modules/party/memberStore";
import { resolveTripViewer } from "@/modules/party/tripAccess";
import { isWeatherCondition } from "@/modules/weather/scene";
import { parseTripTab } from "@/modules/trip/tripTab";
import type { TripRole } from "@/types";

/** 한국 시간 기준 오늘(YYYY-MM-DD). 서버가 UTC 에서 돌면 한국 아침 9시 전에 하루 전으로 나오는 걸 막는다. */
function todayInKorea(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export const metadata = {
  title: "루트 편집기 (목업)",
};

/**
 * 미리보기 링크에 붙일 쿼리 — 지금 쿼리에서 `as` 만 뺀 것.
 * 함수가 아니라 문자열을 넘기는 이유는 RolePreview 주석에 적어 뒀다.
 */
function queryWithoutRole(
  params: Record<string, string | string[] | undefined>,
): string {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === "as" || value == null) continue;
    for (const v of Array.isArray(value) ? value : [value]) next.append(key, v);
  }
  return next.toString();
}

export default async function TripDemoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const draft = queryToDraft(params);
  // 샘플은 **오늘 출발**로 보여준다 — 지난 날짜면 예보가 없어 날씨 무대가 비어 버린다(mockTripStartingOn 주석).
  const trip = draft ? tripFromDraft(draft) : mockTripStartingOn(todayInKorea());

  // 쿠키로 판정한 진짜 신원. 샘플 여행은 늘 "아는 여행"이라 null 이 오지 않는다.
  const viewer = await resolveTripViewer(trip.id);

  // 미리보기가 있으면 권한만 갈아끼운다. 모르는 값이 오면 조용히 무시한다.
  const role: TripRole = isTripRole(params.as)
    ? params.as
    : (viewer?.role ?? "owner");

  // 연출 미리보기. 모르는 값이 오면 조용히 무시한다(`?as=` 와 같은 태도).
  const sky = isWeatherCondition(params.sky) ? params.sky : null;

  // 2026-11-17 오너: 데모는 앱 버전 — PC 에서도 폰 화면 틀 안에서 보인다(`?frame=0` 이면 넓은 화면)
  return (
    <PhoneFrame>
    <RouteEditor
      key={draft ? JSON.stringify(draft) : "sample"}
      recordKey={draft ? JSON.stringify(draft) : "sample"}
      initialTrip={trip}
      baseLabel={draft?.placeName || undefined}
      role={role}
      // 참여한 사람은 자기 닉네임으로 보인다. 아직 참여 전(목업 주최자)이면 이름을
      //   띠에 적지 않는다 — "지민"이라고 적어 두면 오너가 자기 이름으로 착각한다.
      displayName={viewer?.joined ? viewer.displayName : undefined}
      me={viewer?.actor ?? null}
      members={listMembers(trip.id)}
      rolePreview={{ path: "/trip/demo", query: queryWithoutRole(params) }}
      skyPreview={sky}
      initialTab={parseTripTab(params.tab)}
    />
    </PhoneFrame>
  );
}
