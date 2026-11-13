import { describe, expect, it } from "vitest";
import { mockTrip } from "@/modules/trip/mock";
import {
  EXPIRED_PLACE_NAME,
  applyIdMap,
  changedStopIds,
  loadedToTrip,
  roleForGuest,
  savePayloadSchema,
  tripToPayload,
} from "@/modules/trip/tripRows";

const trip = mockTrip();
const UUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** 저장 요청 본문을 load_trip() 이 돌려줄 모양으로 바꾼다(실DB 없이 왕복을 확인하려고). */
function asLoaded(payload: ReturnType<typeof tripToPayload>, opts: { expired?: boolean } = {}) {
  return {
    id: UUID(1),
    title: payload.title,
    ownerGuestId: "g_owner",
    base: payload.base,
    startDate: payload.startDate,
    endDate: payload.endDate,
    moodIds: payload.moodIds,
    defaultRadiusM: payload.defaultRadiusM,
    createdAt: "2026-11-13T00:00:00Z",
    updatedAt: "2026-11-13T00:00:00Z",
    members: [{ guestId: "g_editor", userId: null, role: "editor", displayName: "민영", joinedAt: "2026-11-13T00:00:00Z" }],
    days: payload.days.map((d) => ({
      id: d.id,
      dayIndex: d.dayIndex,
      date: d.date,
      memo: d.memo,
      stops: d.stops.map((s) => ({ ...s, sortKey: String(s.sortKey), display: opts.expired ? null : s.display })),
    })),
  };
}

describe("tripToPayload / savePayloadSchema", () => {
  it("turns the editor trip into a body the server accepts", () => {
    const payload = tripToPayload(trip);
    expect(savePayloadSchema.safeParse(payload).success).toBe(true);
    expect(payload.days.flatMap((d) => d.stops)).toHaveLength(trip.days.reduce((n, d) => n + d.stops.length, 0));
  });

  it("only sends display fields that exist", () => {
    const payload = tripToPayload(trip);
    const display = payload.days[0].stops[0].display;
    expect(display).not.toBeNull();
    expect(Object.values(display ?? {}).every((v) => v !== undefined)).toBe(true);
  });

  it("rejects bodies the database would choke on", () => {
    const ok = tripToPayload(trip);
    const bad = (patch: Record<string, unknown>) => savePayloadSchema.safeParse({ ...ok, ...patch }).success;
    expect(bad({ title: "  " })).toBe(false);
    expect(bad({ endDate: "2000-01-01" })).toBe(false);
    expect(bad({ days: [] })).toBe(false);
    expect(bad({ days: [ok.days[0], ok.days[0]] })).toBe(false);
    const badStop = { ...ok.days[0].stops[0], source: "mock" };
    expect(bad({ days: [{ ...ok.days[0], stops: [badStop] }] })).toBe(false);
    const badDisplay = { ...ok.days[0].stops[0], display: { name: "x", secret: "y" } };
    expect(bad({ days: [{ ...ok.days[0], stops: [badDisplay] }] })).toBe(false);
  });
});

describe("loadedToTrip", () => {
  it("round-trips stops, order data, votes and notes", () => {
    const { trip: back } = loadedToTrip(asLoaded(tripToPayload(trip)));
    const strip = (t: typeof trip) =>
      t.days.map((d) => d.stops.map((s) => [s.id, s.place.placeId, s.place.name, s.sortKey, s.voters, s.note, s.addedBy]));
    expect(strip(back)).toEqual(strip(trip));
    expect(back.id).toBe(UUID(1));
    expect(back.days.every((d) => d.tripId === UUID(1) && d.stops.every((s) => s.dayId === d.id))).toBe(true);
  });

  it("says the name has to be reloaded instead of showing expired Google content", () => {
    const { trip: back } = loadedToTrip(asLoaded(tripToPayload(trip), { expired: true }));
    expect(back.days[0].stops[0].place.name).toBe(EXPIRED_PLACE_NAME);
    expect(back.days[0].stops[0].place.rating).toBeUndefined();
  });

  it("throws on a malformed row so the server can answer 500", () => {
    expect(() => loadedToTrip({ id: "x" })).toThrow();
  });
});

describe("roleForGuest", () => {
  const loaded = { ownerGuestId: "g_owner", members: asLoaded(tripToPayload(trip)).members as never };
  it("finds owner, member role, or no access", () => {
    expect(roleForGuest(loaded, "g_owner")).toBe("owner");
    expect(roleForGuest(loaded, "g_editor")).toBe("editor");
    expect(roleForGuest(loaded, "g_stranger")).toBeNull();
    expect(roleForGuest(loaded, null)).toBeNull();
  });
});

describe("applyIdMap / changedStopIds", () => {
  it("moves the editor to the new uuids and keeps unmapped ids", () => {
    const firstStop = trip.days[0].stops[0].id;
    const result = { id: UUID(9), dayIds: { [trip.days[0].id]: UUID(2) }, stopIds: { [firstStop]: UUID(3), same: "same" } };
    const next = applyIdMap(trip, result);
    expect(next.id).toBe(UUID(9));
    expect(next.days[0].id).toBe(UUID(2));
    expect(next.days[0].stops[0]).toMatchObject({ id: UUID(3), dayId: UUID(2) });
    expect(next.days[0].stops[1].id).toBe(trip.days[0].stops[1].id);
    expect(next.days[1].id).toBe(trip.days[1].id);
    expect(changedStopIds(result.stopIds)).toEqual([[firstStop, UUID(3)]]);
  });
});
