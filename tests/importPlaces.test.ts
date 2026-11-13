import { describe, expect, it } from "vitest";
import { mockTrip } from "@/modules/trip/mock";
import { importableDays, stopFromImported } from "@/modules/trip/importPlaces";
import { EXPIRED_PLACE_NAME } from "@/modules/trip/tripRows";

describe("importableDays", () => {
  const trip = mockTrip();

  it("lists named places per day without notes, votes or member ids", () => {
    const days = importableDays(trip);
    expect(days.length).toBeGreaterThan(0);
    const json = JSON.stringify(days);
    expect(json).not.toMatch(/voters|addedBy|note|g_me|g_friend/);
    expect(days[0].places[0]).toMatchObject({ placeId: trip.days[0].stops[0].place.placeId, name: trip.days[0].stops[0].place.name });
  });

  it("skips expired names, duplicates within a day, and empty days", () => {
    const t = mockTrip();
    const first = t.days[0].stops[0];
    t.days[0].stops = [first, { ...first, id: "dup" }, { ...first, id: "x", place: { ...first.place, placeId: "gone", name: EXPIRED_PLACE_NAME } }];
    t.days[1].stops = [];
    const days = importableDays(t);
    expect(days).toHaveLength(1);
    expect(days[0].places.map((p) => p.placeId)).toEqual([first.place.placeId]);
  });
});

describe("stopFromImported", () => {
  it("starts as a fresh candidate with no votes, owned by the importer", () => {
    const place = importableDays(mockTrip())[0].places[0];
    const stop = stopFromImported({ dayId: "d1", sortKey: 2048, place, addedBy: { kind: "guest", id: "p_me" }, newId: () => "fixed" });
    expect(stop.id).toBe("imp_fixed");
    const long = stopFromImported({ dayId: "x".repeat(36), sortKey: 1, place: { ...place, placeId: "p".repeat(300) }, addedBy: null });
    expect(long.id.length).toBeLessThanOrEqual(200);
    expect(stop).toMatchObject({ dayId: "d1", sortKey: 2048, status: "candidate", source: "search", voters: [], note: null, moodScore: null });
    expect(stop.place).toMatchObject({ placeId: place.placeId, name: place.name, category: place.category });
    expect(stop.addedBy).toEqual({ kind: "guest", id: "p_me" });
  });
});
