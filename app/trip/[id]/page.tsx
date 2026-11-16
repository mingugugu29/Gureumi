// [여행루트] 저장한 여행 열기 — Supabase(0005 load_trip) 에서 읽어 편집기로 그린다.
//
// 권한은 **서버가 쿠키로 읽은 신원**으로만 정한다(tripRows.roleForGuest).
//   주최자도 일행도 아니면 여행이 있는지조차 알려주지 않는다(404).
// 초대 링크·일행·코멘트는 2026-11-13 부터 Supabase 로 돈다(0006). partyMock={false} 는
//   "목업이 아니다"라는 뜻이고, 편집기는 saved 가 있으면 일행 UI 를 켠다.
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import RouteEditor from "@/components/trip/RouteEditor";
import { readGuestId } from "@/modules/party/guestSession";
import { roleForGuest } from "@/modules/trip/tripRows";
import { TripStoreError, loadTrip } from "@/lib/tripStore";
import type { TripMember } from "@/types";
import { listMembers } from "@/modules/party/partyRepo";
import { parseTripTab } from "@/modules/trip/tripTab";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 여행" };

export default async function SavedTripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  // 아래 탭(?tab=map 등) — 새로고침·공유 링크에서도 그 탭으로 연다. (v3-G)
  const initialTab = parseTripTab((await searchParams).tab);
  if (!z.string().uuid().safeParse(id).success) notFound();

  let result: Awaited<ReturnType<typeof loadTrip>>;
  try {
    result = await loadTrip(id);
  } catch (error) {
    if (error instanceof TripStoreError && error.code === "unconfigured") {
      return (
        <main className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center px-6 text-center">
          <h1 className="text-lg font-semibold text-ink">저장소가 아직 연결되지 않았어요</h1>
          <p className="mt-2 text-sm text-muted">Supabase 를 연결하면 저장한 여행을 여기서 열 수 있어요.</p>
          <Link href="/" className="mt-5 rounded-full border border-line px-4 py-2 text-sm text-ink">
            처음으로
          </Link>
        </main>
      );
    }
    throw error;
  }

  const guestId = await readGuestId();
  const role = result ? roleForGuest(result.loaded, guestId) : null;
  if (!result || !role) notFound();

  // 일행 목록은 일행 API 와 **같은 곳·같은 순서**로 읽는다 — 구르미 기본값이 들어온 순서로 정해져서,
  //   여기와 일행 시트의 순서가 다르면 내 구르미가 화면마다 달라 보인다. 실패하면 load_trip 의 목록으로.
  let members: TripMember[] = await listMembers(id).catch(() => [] as TripMember[]);
  if (members.length === 0) members = result.loaded.members.flatMap((m, i) => {
    const actor = m.guestId ? ({ kind: "guest", id: m.guestId } as const) : m.userId ? ({ kind: "user", id: m.userId } as const) : null;
    return actor ? [{ id: `${id}_${i}`, tripId: id, displayName: m.displayName, actor, role: m.role, joinedAt: m.joinedAt }] : [];
  });

  return (
    <RouteEditor
      key={id}
      initialTrip={result.trip}
      recordKey={id}
      role={role}
      me={guestId ? { kind: "guest", id: guestId } : null}
      members={members}
      saved={{ id, updatedAt: result.loaded.updatedAt }}
      partyMock={false}
      initialTab={initialTab}
    />
  );
}
