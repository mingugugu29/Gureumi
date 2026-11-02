// [여행루트] 여행 만들기(표지). 여행지·날짜를 정해 빈 일정표를 만든다.
// 기존 여행을 고치러 올 때는 쿼리로 현재 값이 들어온다(/trip/new?lat=…&start=…).
import TripCreateForm from "@/components/trip/TripCreateForm";
import { queryToDraft } from "@/modules/trip/draft";

export const metadata = {
  title: "여행 만들기 — 여행 루트 플래너",
};

export default async function TripNewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialDraft = queryToDraft(params) ?? undefined;
  return <TripCreateForm initialDraft={initialDraft} />;
}
