// [여행루트] V3 루트 편집기 (목업 데이터).
//
// 표지(/trip/new)에서 넘어오면 그 여행지·날짜로 빈 일정표를 만든다.
// 쿼리가 없으면 샘플(전주 1박2일)을 보여준다.
// 실제 여행 라우트(/trip/[id])는 V4에서 Supabase 연동과 함께 만든다.
//
// V5-a: `?as=owner|editor|viewer` 로 **권한별 화면을 미리 볼 수 있다**.
//   ⚠️ 목업 전용 장치다. 실제 여행에서는 권한을 서버가 정한다 — 주소창으로 바꿀 수 있으면
//      그건 권한이 아니라 장식이다. 그래서 이 파라미터는 이 파일 밖으로 나가지 않는다.
import RouteEditor from "@/components/trip/RouteEditor";
import { queryToDraft } from "@/modules/trip/draft";
import { mockTrip, tripFromDraft } from "@/modules/trip/mock";
import { isTripRole } from "@/modules/party/permissions";
import type { TripRole } from "@/types";

export const metadata = {
  title: "루트 편집기 (목업) — 여행 루트 플래너",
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

  // 모르는 값이 오면 조용히 주최자로 — 목업이라 막을 이유가 없다
  const role: TripRole = isTripRole(params.as) ? params.as : "owner";

  return (
    <RouteEditor
      initialTrip={draft ? tripFromDraft(draft) : mockTrip()}
      baseLabel={draft?.placeName || undefined}
      role={role}
      displayName={role === "owner" ? undefined : "초대받은 일행"}
      rolePreview={{ path: "/trip/demo", query: queryWithoutRole(params) }}
    />
  );
}
