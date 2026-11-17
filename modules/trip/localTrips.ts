// [내 여행] 이 폰(브라우저)에 저장하는 여행. (2026-11-17 오너: "폰+서버 같이" — 내 여행은 폰에 바로)
//
// 왜 두 칸으로 나누나
//   목록(요약)과 본문(Trip 전체)을 따로 둔다. 마이페이지는 목록만 읽으면 되고, 여행 하나가 커져도
//   목록을 읽을 때 다른 여행 본문까지 다 풀지 않는다.
//     gurumi:trips:v1              → LocalTripSummary[] (최근 수정 순)
//     gurumi:trip:v1:<localId>     → { trip, seen: { placeId: 처음 본 시각 } }
//
// 🔒 Codex 계획 검증(2026-11-17) 반영
//   ① Google 장소 정보(이름·평점·사진 등)는 오래 들고 있으면 안 된다 — 서버(places_cache)와 같은 규칙으로
//      **처음 본 지 30일**이 지나면 읽을 때 표시 정보를 걷어내고 "다시 불러와야 해요"로 바꾼다.
//      place_id·분류·좌표·사용자가 쓴 것(메모·시각·투표)은 남긴다.
//   ② 같은 여행을 탭 두 개에서 열면 서로 덮어쓴다 → 요약에 rev(고친 횟수)를 두고, 쓸 때 "내가 읽은 rev"와
//      다르면 conflict 로 거절한다. 화면은 "다른 탭에서 바뀌었어요"를 띄우고 자동 저장을 멈춘다.
//   ③ 저장이 막힌 브라우저(사생활 모드·용량 초과)에서는 던지지 않고 결과로 알린다 — 편집은 계속 된다.
//
// 순수함수 + StorageLike 주입 — 단위 테스트 대상.
import type { Place, Trip } from "@/types";
import { EXPIRED_PLACE_NAME } from "./tripRows";

export const LOCAL_INDEX_KEY = "gurumi:trips:v1";
export const LOCAL_TRIP_PREFIX = "gurumi:trip:v1:";
/** 이 기기에 둘 수 있는 여행 수. 넘으면 새로 만들기 전에 지우라고 안내한다. */
export const LOCAL_TRIPS_MAX = 50;
/** Google 표시 정보를 들고 있을 수 있는 기간. */
export const PLACE_DISPLAY_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface LocalTripSummary {
  localId: string;
  title: string;
  startDate: string;
  endDate: string;
  dayCount: number;
  stopCount: number;
  /** ISO. 목록 정렬 기준. */
  updatedAt: string;
  /** 고친 횟수 — 탭 두 개가 서로 덮어쓰지 않게(위 ②). */
  rev: number;
  /** 서버에 저장(일행 공유)했으면 그 여행 id — 그 뒤로는 서버 여행이 원본이다. */
  serverId?: string;
}

interface StoredBody {
  trip: Trip;
  /** placeId → 처음 본 시각(ISO). */
  seen: Record<string, string>;
}

const LOCAL_ID_RE = /^local_[0-9a-f-]{36}$/;

export function isLocalId(value: unknown): value is string {
  return typeof value === "string" && LOCAL_ID_RE.test(value);
}

export function newLocalId(uuid: () => string = () => crypto.randomUUID()): string {
  return `local_${uuid()}`;
}

function summarize(localId: string, trip: Trip, updatedAt: string, rev: number, serverId?: string): LocalTripSummary {
  return {
    localId,
    title: trip.title,
    startDate: trip.startDate,
    endDate: trip.endDate,
    dayCount: trip.days.length,
    stopCount: trip.days.reduce((n, d) => n + d.stops.length, 0),
    updatedAt,
    rev,
    ...(serverId ? { serverId } : {}),
  };
}

function isSummary(v: unknown): v is LocalTripSummary {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return (
    isLocalId(s.localId) &&
    typeof s.title === "string" &&
    typeof s.startDate === "string" &&
    typeof s.endDate === "string" &&
    typeof s.dayCount === "number" &&
    typeof s.stopCount === "number" &&
    typeof s.updatedAt === "string" &&
    typeof s.rev === "number" &&
    (s.serverId === undefined || typeof s.serverId === "string")
  );
}

/** 모양만 본다 — 편집기가 읽다 터지지 않을 만큼(제목·기간·기준 위치·Day·장소). */
export function isTripShape(v: unknown): v is Trip {
  if (!v || typeof v !== "object") return false;
  const t = v as Record<string, unknown>;
  const base = t.base as Record<string, unknown> | undefined;
  return (
    typeof t.id === "string" &&
    typeof t.title === "string" &&
    typeof t.startDate === "string" &&
    typeof t.endDate === "string" &&
    !!base &&
    typeof base.lat === "number" &&
    typeof base.lng === "number" &&
    Array.isArray(t.days) &&
    t.days.every((d) => {
      if (!d || typeof d !== "object") return false;
      const day = d as { dayIndex?: unknown; stops?: unknown };
      return (
        typeof day.dayIndex === "number" &&
        Array.isArray(day.stops) &&
        day.stops.every((s) => {
          const p = (s as { place?: Place } | null)?.place;
          return !!p && typeof p.placeId === "string" && typeof p.location?.lat === "number" && typeof p.location?.lng === "number";
        })
      );
    })
  );
}

function readJson(storage: StorageLike, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** 이 기기의 여행 목록(최근 수정 순). 깨진 줄은 뺀다. */
export function listLocalTrips(storage: StorageLike): LocalTripSummary[] {
  const raw = readJson(storage, LOCAL_INDEX_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter(isSummary).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function findLocalSummary(storage: StorageLike, localId: string): LocalTripSummary | null {
  return listLocalTrips(storage).find((s) => s.localId === localId) ?? null;
}

/** 30일 지난 장소의 Google 표시 정보를 걷어낸다(위 ①). */
export function expirePlaceDisplay(trip: Trip, seen: Record<string, string>, now: number): Trip {
  let changed = false;
  const days = trip.days.map((d) => ({
    ...d,
    stops: d.stops.map((s) => {
      const at = Date.parse(seen[s.place.placeId] ?? "");
      if (!Number.isFinite(at) || now - at <= PLACE_DISPLAY_TTL_MS) return s;
      if (s.place.name === EXPIRED_PLACE_NAME) return s;
      changed = true;
      const { placeId, category, location } = s.place;
      return { ...s, place: { placeId, category, location, name: EXPIRED_PLACE_NAME } };
    }),
  }));
  return changed ? { ...trip, days } : trip;
}

export interface LoadedLocalTrip {
  trip: Trip;
  summary: LocalTripSummary;
}

/** 여행 하나 읽기. 목록에 없거나 본문이 깨졌으면 null. */
export function readLocalTrip(
  storage: StorageLike,
  localId: string,
  now: number = Date.now(),
): LoadedLocalTrip | null {
  if (!isLocalId(localId)) return null;
  const summary = findLocalSummary(storage, localId);
  if (!summary) return null;
  const raw = readJson(storage, LOCAL_TRIP_PREFIX + localId) as Partial<StoredBody> | null;
  if (!raw || !isTripShape(raw.trip)) return null;
  const seen = raw.seen && typeof raw.seen === "object" ? raw.seen : {};
  return { trip: expirePlaceDisplay(raw.trip, seen, now), summary };
}

export type WriteResult =
  | { ok: true; rev: number }
  | { ok: false; reason: "full" | "blocked" | "too_many" | "conflict" | "shared" };

function writeIndex(storage: StorageLike, list: LocalTripSummary[]): void {
  storage.setItem(LOCAL_INDEX_KEY, JSON.stringify(list));
}

/**
 * 여행 저장(새로 또는 덮어쓰기).
 *   expectedRev: 내가 읽었던 rev(새 여행이면 null). 저장소의 rev 와 다르면 다른 탭이 먼저 고친 것 → conflict.
 *   본문을 먼저 쓰고 목록을 고친다 — 목록만 있고 본문이 없는 여행이 생기지 않게.
 */
export function writeLocalTrip(
  storage: StorageLike,
  localId: string,
  trip: Trip,
  expectedRev: number | null,
  now: Date = new Date(),
): WriteResult {
  if (!isLocalId(localId)) return { ok: false, reason: "blocked" };
  const list = listLocalTrips(storage);
  const prev = list.find((s) => s.localId === localId);
  if (prev) {
    if (prev.serverId) return { ok: false, reason: "shared" };
    if (expectedRev === null || prev.rev !== expectedRev) return { ok: false, reason: "conflict" };
  } else if (expectedRev !== null) {
    // 읽었던 여행이 그새 지워졌다(다른 탭에서 삭제) — 되살리지 않는다
    return { ok: false, reason: "conflict" };
  } else if (list.length >= LOCAL_TRIPS_MAX) {
    return { ok: false, reason: "too_many" };
  }

  // 처음 본 시각: 이미 있던 장소는 예전 값을 그대로(저장할 때마다 30일이 늘어나면 안 된다)
  const old = readJson(storage, LOCAL_TRIP_PREFIX + localId) as Partial<StoredBody> | null;
  const oldSeen = old?.seen && typeof old.seen === "object" ? old.seen : {};
  const seen: Record<string, string> = {};
  for (const d of trip.days) {
    for (const s of d.stops) seen[s.place.placeId] = oldSeen[s.place.placeId] ?? now.toISOString();
  }

  const rev = (prev?.rev ?? 0) + 1;
  try {
    storage.setItem(LOCAL_TRIP_PREFIX + localId, JSON.stringify({ trip, seen } satisfies StoredBody));
    writeIndex(storage, [summarize(localId, trip, now.toISOString(), rev), ...list.filter((s) => s.localId !== localId)]);
    return { ok: true, rev };
  } catch (e) {
    const full = e instanceof DOMException && /quota/i.test(e.name + e.message);
    return { ok: false, reason: full ? "full" : "blocked" };
  }
}

/** 서버에 저장(공유)한 뒤 — 목록에 서버 id 를 남긴다. 그 뒤 이 사본은 고치지 않는다(writeLocalTrip → shared). */
export function markServerSaved(storage: StorageLike, localId: string, serverId: string): void {
  const list = listLocalTrips(storage);
  if (!list.some((s) => s.localId === localId)) return;
  try {
    writeIndex(
      storage,
      list.map((s) => (s.localId === localId ? { ...s, serverId } : s)),
    );
  } catch {
    /* 못 남겨도 서버 저장은 끝났다 */
  }
}

/**
 * 이 기기에서 지우기 — 목록 먼저, 그다음 본문. 성공했는지 돌려준다(Codex 재검증: 실패를 삼키면
 *   부르는 쪽이 성공으로 알고 기록·사진만 지워 여행은 남고 부속 데이터만 사라질 수 있었다).
 *   목록에서 빠지면 그 여행은 보이지 않으므로 목록 쓰기가 성공의 기준이다.
 */
export function removeLocalTrip(storage: StorageLike, localId: string): boolean {
  try {
    writeIndex(
      storage,
      listLocalTrips(storage).filter((s) => s.localId !== localId),
    );
  } catch {
    return false;
  }
  try {
    storage.removeItem(LOCAL_TRIP_PREFIX + localId);
  } catch {
    /* 목록에서 빠졌으니 남은 본문은 보이지 않는다 */
  }
  return true;
}
