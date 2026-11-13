// [여행루트] 여행 저장소 — Supabase(0005 함수 셋)를 부르는 **서버 전용** 얇은 층.
//
// ⚠️ 서버 전용(service_role). 클라이언트 컴포넌트에서 import 하면 안 된다.
// 신원(guestId)은 부르는 쪽이 **httpOnly 쿠키에서 읽은 값**만 넘긴다 — 요청 본문의 값을 믿지 않는다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "./supabase";
import { loadedToTrip, type LoadedTrip, type SavePayload, type SaveResponse } from "@/modules/trip/tripRows";
import type { Trip } from "@/types";

export type StoreError = "unconfigured" | "forbidden" | "not_found" | "conflict" | "failed";

export class TripStoreError extends Error {
  constructor(readonly code: StoreError, detail?: string) {
    super(detail ?? code);
  }
}

/** Supabase 키가 없으면 "unconfigured" — 화면이 "저장소가 아직 연결되지 않았어요"라고 말한다. */
function client(): SupabaseClient {
  try {
    return serverClient();
  } catch {
    throw new TripStoreError("unconfigured");
  }
}

/** 함수가 `raise exception 'forbidden'` 처럼 던진 이름을 우리 오류로 옮긴다. */
function fromDbError(message: string): TripStoreError {
  for (const code of ["forbidden", "not_found", "conflict"] as const) {
    if (message.includes(code)) return new TripStoreError(code);
  }
  return new TripStoreError("failed", message);
}

export async function saveTrip(input: {
  tripId: string | null;
  guestId: string;
  expectedUpdatedAt: string | null;
  force: boolean;
  payload: SavePayload;
}): Promise<SaveResponse> {
  const { data, error } = await client().rpc("save_trip_snapshot", {
    p_trip_id: input.tripId,
    p_actor_guest: input.guestId,
    p_expected_updated_at: input.expectedUpdatedAt,
    p_force: input.force,
    p_trip: input.payload,
  });
  if (error) throw fromDbError(error.message);
  return data as SaveResponse;
}

export async function loadTrip(tripId: string): Promise<{ trip: Trip; loaded: LoadedTrip } | null> {
  const { data, error } = await client().rpc("load_trip", { p_trip_id: tripId });
  if (error) throw fromDbError(error.message);
  if (data == null) return null;
  return loadedToTrip(data);
}

export interface MyTripSummary {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  updatedAt: string;
  role: "owner" | "editor" | "viewer";
  dayCount: number;
  stopCount: number;
}

export async function listMyTrips(guestId: string): Promise<MyTripSummary[]> {
  const { data, error } = await client().rpc("list_my_trips", { p_actor_guest: guestId });
  if (error) throw fromDbError(error.message);
  return (data ?? []) as MyTripSummary[];
}
