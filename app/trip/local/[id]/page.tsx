// [내 여행] 이 폰에 저장한 여행 — 본문은 기기 저장소에 있어서 클라이언트가 읽어 그린다. (2026-11-17)
import LocalTripEditor from "@/components/trip/LocalTripEditor";

export const metadata = { title: "내 여행" };

export default async function LocalTripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LocalTripEditor localId={id} />;
}
