// [여행루트] 내 여행 — 이 브라우저(게스트 쿠키)로 저장했거나 참여한 여행 목록. Supabase(0005 list_my_trips).
//
// 신원은 httpOnly 쿠키다. 로그인이 생기기 전까지는 **같은 브라우저**에서만 내 여행이 보인다 —
//   쿠키를 지우거나 다른 기기에서 열면 목록이 비어 보인다. 화면에 그 사실을 적는다.
import Link from "next/link";
import { readGuestId } from "@/modules/party/guestSession";
import { TripStoreError, listMyTrips, type MyTripSummary } from "@/lib/tripStore";
import { ROLE_LABEL } from "@/modules/party/permissions";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 여행" };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 pb-16 pt-8">
      <Link href="/" className="text-sm text-muted hover:text-ink">
        ‹ 처음으로
      </Link>
      <h1 className="mt-4 text-2xl font-bold tracking-tightish text-ink">내 여행</h1>
      <p className="mt-1 text-xs text-muted">
        이 브라우저로 저장했거나 참여한 여행이에요. 다른 기기에서는 아직 보이지 않아요.
      </p>
      {children}
    </main>
  );
}

export default async function MyTripsPage() {
  const guestId = await readGuestId();
  let trips: MyTripSummary[] = [];
  if (guestId) {
    try {
      trips = await listMyTrips(guestId);
    } catch (error) {
      if (error instanceof TripStoreError && error.code === "unconfigured") {
        return (
          <Shell>
            <p className="mt-8 rounded-2xl border border-line bg-surface/70 p-4 text-sm text-muted">
              저장소(Supabase)가 아직 연결되지 않았어요. 연결하면 저장한 여행이 여기에 모여요.
            </p>
          </Shell>
        );
      }
      throw error;
    }
  }

  return (
    <Shell>
      {trips.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line bg-surface/70 p-5 text-center">
          <p className="text-sm text-muted">아직 저장한 여행이 없어요.</p>
          <Link href="/trip/new" className="mt-3 inline-block rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper">
            새 여행 만들기
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {trips.map((t) => (
            <li key={t.id}>
              <Link
                href={`/trip/${t.id}`}
                className="block rounded-2xl border border-line bg-surface/80 p-4 shadow-soft transition hover:border-brand-300"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{t.title}</span>
                    <span className="mt-1 block text-xs text-muted">
                      {t.startDate} ~ {t.endDate} · {t.dayCount}일 · {t.stopCount}곳
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
                    {ROLE_LABEL[t.role]}
                  </span>
                </span>
                <span className="mt-2 block text-[11px] text-muted-soft">
                  마지막 저장 {new Date(t.updatedAt).toLocaleString("ko-KR")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}
