import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockTrip } from "@/modules/trip/mock";
import { tripToPayload } from "@/modules/trip/tripRows";

// Supabase 를 흉내 낸다 — 실DB 없이 "DB 가 이렇게 답하면 우리는 이렇게 응답한다"만 본다.
const rpc = vi.fn();
let configured = true;
vi.mock("@/lib/supabase", () => ({
  serverClient: () => {
    if (!configured) throw new Error("env missing");
    return { rpc };
  },
}));

const { saveTrip, loadTrip, listMyTrips, TripStoreError } = await import("@/lib/tripStore");
const { readSaveBody, storeErrorResponse } = await import("@/lib/tripApi");

const payload = tripToPayload(mockTrip());
const save = () => saveTrip({ tripId: null, guestId: "g_1", expectedUpdatedAt: null, force: false, payload });

beforeEach(() => {
  rpc.mockReset();
  configured = true;
});

describe("tripStore", () => {
  it("passes the server-read identity and payload to save_trip_snapshot", async () => {
    rpc.mockResolvedValue({ data: { id: "t", updatedAt: "u", dayIds: {}, stopIds: {} }, error: null });
    await expect(save()).resolves.toMatchObject({ id: "t" });
    expect(rpc).toHaveBeenCalledWith("save_trip_snapshot", expect.objectContaining({ p_actor_guest: "g_1", p_trip_id: null, p_trip: payload }));
  });

  it("maps database exceptions to our error codes", async () => {
    for (const code of ["forbidden", "not_found", "conflict"] as const) {
      rpc.mockResolvedValue({ data: null, error: { message: code } });
      await expect(save()).rejects.toMatchObject({ code });
    }
    rpc.mockResolvedValue({ data: null, error: { message: "syntax error at or near" } });
    await expect(save()).rejects.toMatchObject({ code: "failed" });
  });

  it("reports an unconfigured store instead of crashing", async () => {
    configured = false;
    await expect(save()).rejects.toMatchObject({ code: "unconfigured" });
    await expect(listMyTrips("g_1")).rejects.toBeInstanceOf(TripStoreError);
  });

  it("returns null for a trip that does not exist", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(loadTrip("00000000-0000-4000-8000-000000000001")).resolves.toBeNull();
  });
});

describe("tripApi", () => {
  const req = (body: string, type = "application/json") =>
    new Request("http://x/api/trips", { method: "POST", headers: { "content-type": type }, body });

  it("accepts a valid save body", async () => {
    const read = await readSaveBody(req(JSON.stringify({ trip: payload })));
    expect(read.error).toBeUndefined();
  });

  it("refuses non-JSON, oversized, malformed and invalid bodies", async () => {
    expect((await readSaveBody(req("trip=1", "application/x-www-form-urlencoded"))).error?.status).toBe(415);
    expect((await readSaveBody(req("x".repeat(600 * 1024)))).error?.status).toBe(413);
    expect((await readSaveBody(req("{broken"))).error?.status).toBe(400);
    expect((await readSaveBody(req(JSON.stringify({ trip: { ...payload, title: "" } })))).error?.status).toBe(400);
  });

  it("answers with a status per error and never leaks the database message", async () => {
    const cases: Array<[InstanceType<typeof TripStoreError>["code"], number]> = [
      ["unconfigured", 503],
      ["forbidden", 403],
      ["not_found", 404],
      ["conflict", 409],
    ];
    for (const [code, status] of cases) expect(storeErrorResponse(new TripStoreError(code)).status).toBe(status);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = storeErrorResponse(new TripStoreError("failed", "relation stops does not exist"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("relation");
    spy.mockRestore();
  });
});
