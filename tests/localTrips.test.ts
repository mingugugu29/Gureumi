// 이 폰에 저장하는 여행(2026-11-17) — 목록·본문 두 칸, rev 충돌, 30일 표시 정보 만료, 실패를 결과로.
import { describe, expect, it } from "vitest";
import {
  isLocalId,
  LOCAL_INDEX_KEY,
  LOCAL_TRIP_PREFIX,
  LOCAL_TRIPS_MAX,
  listLocalTrips,
  markServerSaved,
  newLocalId,
  PLACE_DISPLAY_TTL_MS,
  readLocalTrip,
  removeLocalTrip,
  writeLocalTrip,
  type StorageLike,
} from "@/modules/trip/localTrips";
import { EXPIRED_PLACE_NAME } from "@/modules/trip/tripRows";
import type { Trip } from "@/types";
import { makePlace, makeStop } from "./helpers";

function memory(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

const ID = (n: number) => `local_00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const T0 = new Date("2026-11-17T00:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

function trip(title = "전주 1박2일", placeIds: string[] = ["ChIJ_a"]): Trip {
  return {
    id: "trip_draft",
    title,
    base: { lat: 35.8, lng: 127.1 },
    startDate: "2026-11-20",
    endDate: "2026-11-21",
    moodIds: [],
    defaultRadiusM: 1500,
    createdAt: T0.toISOString(),
    days: [
      {
        id: "d1",
        tripId: "t",
        dayIndex: 1,
        date: null,
        memo: null,
        totalDistM: null,
        stops: placeIds.map((pid, i) =>
          makeStop(`s${i}`, i + 1, { note: "메모", place: makePlace({ placeId: pid, name: `이름${i}`, rating: 4.5 }) }),
        ),
      },
      { id: "d2", tripId: "t", dayIndex: 2, date: null, memo: null, totalDistM: null, stops: [] },
    ],
  };
}

describe("localId", () => {
  it("모양", () => {
    expect(isLocalId(newLocalId())).toBe(true);
    expect(isLocalId("trip_draft")).toBe(false);
    expect(isLocalId("local_../x")).toBe(false);
  });
});

describe("쓰기·읽기·목록", () => {
  it("새 여행 → rev 1, 최근 수정 순", () => {
    const s = memory();
    expect(writeLocalTrip(s, ID(1), trip("A"), null, at(1000))).toEqual({ ok: true, rev: 1 });
    expect(writeLocalTrip(s, ID(2), trip("B"), null, at(2000))).toEqual({ ok: true, rev: 1 });
    const list = listLocalTrips(s);
    expect(list.map((x) => x.title)).toEqual(["B", "A"]);
    expect(list[0]).toMatchObject({ dayCount: 2, stopCount: 1 });
    expect(readLocalTrip(s, ID(1), at(3000).getTime())?.trip.title).toBe("A");
  });
  it("읽은 rev 로 고치면 rev 가 오른다", () => {
    const s = memory();
    writeLocalTrip(s, ID(1), trip("A"), null, at(0));
    expect(writeLocalTrip(s, ID(1), trip("A2"), 1, at(1))).toEqual({ ok: true, rev: 2 });
    expect(listLocalTrips(s)).toHaveLength(1);
  });
  it("지우기가 막히면 false — 부르는 쪽이 기록·사진을 지우지 않게", () => {
    const s = memory();
    writeLocalTrip(s, ID(1), trip(), null);
    s.setItem = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    expect(removeLocalTrip(s, ID(1))).toBe(false);
    expect(listLocalTrips(s)).toHaveLength(1);
  });
  it("지우면 본문·목록 모두", () => {
    const s = memory();
    writeLocalTrip(s, ID(1), trip(), null);
    expect(removeLocalTrip(s, ID(1))).toBe(true);
    expect(listLocalTrips(s)).toEqual([]);
    expect(s.map.has(LOCAL_TRIP_PREFIX + ID(1))).toBe(false);
  });
});

describe("탭 두 개 — rev 충돌", () => {
  it("다른 탭이 먼저 고쳤으면 conflict, 덮어쓰지 않는다", () => {
    const s = memory();
    writeLocalTrip(s, ID(1), trip("처음"), null, at(0)); // rev 1
    expect(writeLocalTrip(s, ID(1), trip("탭A"), 1, at(1))).toEqual({ ok: true, rev: 2 });
    expect(writeLocalTrip(s, ID(1), trip("탭B"), 1, at(2))).toEqual({ ok: false, reason: "conflict" });
    expect(readLocalTrip(s, ID(1))?.trip.title).toBe("탭A");
  });
  it("다른 탭에서 지운 여행은 되살리지 않는다", () => {
    const s = memory();
    writeLocalTrip(s, ID(1), trip(), null);
    removeLocalTrip(s, ID(1));
    expect(writeLocalTrip(s, ID(1), trip(), 1)).toEqual({ ok: false, reason: "conflict" });
    expect(listLocalTrips(s)).toEqual([]);
  });
  it("서버에 공유한 사본은 더 고치지 않는다", () => {
    const s = memory();
    writeLocalTrip(s, ID(1), trip(), null);
    markServerSaved(s, ID(1), "uuid-1");
    expect(listLocalTrips(s)[0].serverId).toBe("uuid-1");
    expect(writeLocalTrip(s, ID(1), trip("고침"), 1)).toEqual({ ok: false, reason: "shared" });
  });
});

describe("Google 표시 정보 30일", () => {
  it("처음 본 지 30일이 지나면 이름·평점을 걷어내고 메모·좌표는 남긴다", () => {
    const s = memory();
    writeLocalTrip(s, ID(1), trip("A", ["ChIJ_old"]), null, at(0));
    // 20일 뒤 새 장소를 더해 저장 — 옛 장소의 '처음 본 시각'은 그대로
    writeLocalTrip(s, ID(1), trip("A", ["ChIJ_old", "ChIJ_new"]), 1, at(20 * 86400_000));
    const later = readLocalTrip(s, ID(1), at(PLACE_DISPLAY_TTL_MS + 1000).getTime())!;
    const [oldStop, newStop] = later.trip.days[0].stops;
    expect(oldStop.place.name).toBe(EXPIRED_PLACE_NAME);
    expect(oldStop.place.rating).toBeUndefined();
    expect(oldStop.place.location).toBeTruthy();
    expect(oldStop.note).toBe("메모");
    expect(newStop.place.name).toBe("이름1");
  });
});

describe("깨진 값·실패", () => {
  it("깨진 목록 줄과 깨진 본문은 거른다", () => {
    const s = memory();
    s.map.set(LOCAL_INDEX_KEY, JSON.stringify([{ localId: "x" }, "nope"]));
    expect(listLocalTrips(s)).toEqual([]);
    writeLocalTrip(s, ID(1), trip(), null);
    s.map.set(LOCAL_TRIP_PREFIX + ID(1), "{not json");
    expect(readLocalTrip(s, ID(1))).toBeNull();
    s.map.set(LOCAL_TRIP_PREFIX + ID(1), JSON.stringify({ trip: { title: "no days" } }));
    expect(readLocalTrip(s, ID(1))).toBeNull();
  });
  it("용량이 차면 던지지 않고 full", () => {
    const s = memory();
    s.setItem = () => {
      throw new DOMException("exceeded", "QuotaExceededError");
    };
    expect(writeLocalTrip(s, ID(1), trip(), null)).toEqual({ ok: false, reason: "full" });
  });
  it("개수 상한 — 새 여행만 막고 있던 여행은 고칠 수 있다", () => {
    const s = memory();
    for (let i = 0; i < LOCAL_TRIPS_MAX; i++) writeLocalTrip(s, ID(i), trip(), null);
    expect(writeLocalTrip(s, ID(999), trip(), null)).toEqual({ ok: false, reason: "too_many" });
    expect(writeLocalTrip(s, ID(3), trip("고침"), 1)).toEqual({ ok: true, rev: 2 });
  });
});
