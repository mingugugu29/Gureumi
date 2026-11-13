import { describe, expect, it } from "vitest";
import { PHOTOS_PER_PLACE_MAX, photosFromStored, planPhotoAdds } from "@/modules/trip/stopNotes";
import { SAMPLE_IMPORT_TRIPS } from "@/modules/trip/sampleTrips";

const jpg = (size = 1000) => ({ type: "image/jpeg", size });

describe("photosFromStored", () => {
  it("reads the old single-Blob value as the first photo", () => {
    const blob = new Blob(["x"], { type: "image/jpeg" });
    expect(photosFromStored(blob)).toEqual([{ id: "legacy", blob, at: "" }]);
  });
  it("keeps valid entries of the new array value and drops junk", () => {
    const blob = new Blob(["x"]);
    const list = photosFromStored([{ id: "a", blob, at: "t" }, { id: 3, blob }, { id: "b" }, null]);
    expect(list.map((p) => p.id)).toEqual(["a"]);
    expect(photosFromStored(undefined)).toEqual([]);
  });
  it("never returns more than the limit", () => {
    const blob = new Blob(["x"]);
    const many = Array.from({ length: PHOTOS_PER_PLACE_MAX + 5 }, (_, i) => ({ id: String(i), blob, at: "" }));
    expect(photosFromStored(many)).toHaveLength(PHOTOS_PER_PLACE_MAX);
  });
});

describe("planPhotoAdds", () => {
  it("accepts several valid photos at once", () => {
    expect(planPhotoAdds(0, [jpg(), jpg(), jpg()])).toMatchObject({ problem: null });
    expect(planPhotoAdds(0, [jpg(), jpg(), jpg()]).accepted).toHaveLength(3);
  });
  it("fills only the remaining room and says how many were left out", () => {
    const plan = planPhotoAdds(PHOTOS_PER_PLACE_MAX - 1, [jpg(), jpg(), jpg()]);
    expect(plan.accepted).toHaveLength(1);
    expect(plan.problem).toContain("2장은 빼고");
  });
  it("skips bad files but keeps the good ones", () => {
    const plan = planPhotoAdds(0, [jpg(), { type: "image/gif", size: 10 }, jpg(6 * 1024 * 1024)]);
    expect(plan.accepted).toHaveLength(1);
    expect(plan.problem).toContain("2장은 넣지 못했어요");
  });
  it("keeps the old single-file message when one bad file is picked", () => {
    expect(planPhotoAdds(0, [{ type: "image/gif", size: 10 }]).problem).toBe("JPG, PNG, WebP 사진만 첨부할 수 있어요.");
  });
});

describe("sample trips for import", () => {
  it("are well-formed and clearly not Google places", () => {
    for (const t of SAMPLE_IMPORT_TRIPS) {
      expect(t.endDate >= t.startDate).toBe(true);
      for (const d of t.days) {
        for (const p of d.places) {
          expect(p.placeId.startsWith("sample_")).toBe(true);
          expect(p.name.length).toBeGreaterThan(0);
          expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
        }
      }
    }
  });
});
