import { describe, expect, it } from "vitest";
import {
  findByPlaceId,
  moveStop,
  nextSortKey,
  sortStops,
} from "@/modules/trip/reorder";
import { SORT_KEY_STEP } from "@/modules/trip/sortKey";
import { makePlace, makeStop } from "./helpers";

/** A(1024) B(2048) C(3072) */
function threeStops() {
  return [
    makeStop("A", 1024),
    makeStop("B", 2048),
    makeStop("C", 3072),
  ];
}

const idsOf = (stops: { id: string }[]) => stops.map((s) => s.id);

describe("sortStops", () => {
  it("정렬키 오름차순으로 세운다", () => {
    const shuffled = [makeStop("C", 3072), makeStop("A", 1024), makeStop("B", 2048)];
    expect(idsOf(sortStops(shuffled))).toEqual(["A", "B", "C"]);
  });

  it("정렬키가 같으면 id로 순서를 고정한다(누가 봐도 같은 순서)", () => {
    const tied = [makeStop("b", 1024), makeStop("a", 1024)];
    expect(idsOf(sortStops(tied))).toEqual(["a", "b"]);
  });

  it("원본 배열을 건드리지 않는다", () => {
    const original = [makeStop("C", 3072), makeStop("A", 1024)];
    sortStops(original);
    expect(idsOf(original)).toEqual(["C", "A"]);
  });
});

describe("moveStop", () => {
  it("맨 뒤 항목을 맨 앞으로 옮긴다", () => {
    const { stops, updates } = moveStop(threeStops(), "C", 0);
    expect(idsOf(stops)).toEqual(["C", "A", "B"]);
    expect(updates).toHaveLength(1);
    expect(updates[0].id).toBe("C");
  });

  it("중간으로 옮긴다", () => {
    const { stops } = moveStop(threeStops(), "A", 1);
    expect(idsOf(stops)).toEqual(["B", "A", "C"]);
  });

  it("맨 뒤로 옮긴다", () => {
    const { stops } = moveStop(threeStops(), "A", 2);
    expect(idsOf(stops)).toEqual(["B", "C", "A"]);
  });

  it("한 행만 쓴다 — 동시편집 충돌을 피하는 핵심", () => {
    const { updates } = moveStop(threeStops(), "C", 0);
    expect(updates).toHaveLength(1);
  });

  it("제자리로 옮기면 쓸 게 없다", () => {
    const { stops, updates } = moveStop(threeStops(), "B", 1);
    expect(idsOf(stops)).toEqual(["A", "B", "C"]);
    expect(updates).toEqual([]);
  });

  it("범위를 벗어난 위치는 양끝으로 맞춘다", () => {
    expect(idsOf(moveStop(threeStops(), "A", 99).stops)).toEqual(["B", "C", "A"]);
    expect(idsOf(moveStop(threeStops(), "C", -5).stops)).toEqual(["C", "A", "B"]);
  });

  it("없는 id면 아무것도 바꾸지 않는다", () => {
    const { stops, updates } = moveStop(threeStops(), "없음", 0);
    expect(idsOf(stops)).toEqual(["A", "B", "C"]);
    expect(updates).toEqual([]);
  });

  it("정렬키 간격이 바닥나면 전체를 다시 벌린다", () => {
    // A와 B가 거의 붙어 있어 사이에 끼워 넣을 수 없는 상태
    const cramped = [
      makeStop("A", 1),
      makeStop("B", 1 + 1e-9),
      makeStop("C", 5000),
    ];
    const { stops, updates } = moveStop(cramped, "C", 1);
    expect(idsOf(stops)).toEqual(["A", "C", "B"]);
    // 전체 재배치이므로 1건보다 많이 쓴다
    expect(updates.length).toBeGreaterThan(1);
    // 다시 벌어져서 이후 삽입이 가능해진다
    expect(stops[1].sortKey - stops[0].sortKey).toBe(SORT_KEY_STEP);
  });

  it("이동 후에도 순서와 정렬키가 어긋나지 않는다", () => {
    const { stops } = moveStop(threeStops(), "C", 0);
    for (let i = 1; i < stops.length; i += 1) {
      expect(stops[i].sortKey).toBeGreaterThan(stops[i - 1].sortKey);
    }
  });
});

describe("nextSortKey", () => {
  it("빈 Day면 STEP", () => {
    expect(nextSortKey([])).toBe(SORT_KEY_STEP);
  });

  it("마지막 키 뒤에 붙인다", () => {
    expect(nextSortKey(threeStops())).toBe(3072 + SORT_KEY_STEP);
  });
});

describe("findByPlaceId", () => {
  it("이미 담긴 장소를 찾아낸다(중복 담기 안내용)", () => {
    const stops = [makeStop("A", 1024, { place: makePlace({ placeId: "pid_1" }) })];
    expect(findByPlaceId(stops, "pid_1")?.id).toBe("A");
    expect(findByPlaceId(stops, "pid_2")).toBeNull();
  });
});
