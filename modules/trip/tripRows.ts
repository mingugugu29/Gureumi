// [여행루트] 편집기의 Trip ↔ Supabase 저장 함수(0005)가 주고받는 모양. 순수함수 — 단위 테스트 대상.
//
// 서버 라우트와 편집기가 **같은 모양**을 쓰도록 여기 한 곳에 둔다.
//   · tripToPayload — 편집기 → 저장 요청 본문
//   · savePayloadSchema — 서버가 그 본문을 믿기 전에 거르는 검사
//   · loadedToTrip — load_trip() 결과 → 편집기 Trip
//   · applyIdMap — 저장 뒤 새 uuid 로 바뀐 Day·방문지 id 를 편집기 상태에 반영
//   · roleForGuest — 주최자/일행 판정(서버가 쿠키로 읽은 신원으로만 부른다)
import { z } from "zod";
import type { ActorRef, Category, Day, Place, Stop, Trip, TripRole } from "@/types";
import { MAX_TRIP_DAYS } from "./schedule";
import { decodeNote, encodeNote } from "./visitTime";

export const TITLE_MAX = 100;
export const STOPS_PER_DAY_MAX = 50;
export const NOTE_MAX = 1000;

export const CATEGORIES = ["restaurant", "cafe", "activity", "other"] as const;
const latLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** 표시용 장소 정보. Google 콘텐츠라 DB 에는 places_cache(≤30일)로만 간다. */
export const displaySchema = z
  .object({
    name: z.string().max(200).optional(),
    rating: z.number().optional(),
    userRatingCount: z.number().optional(),
    priceLevel: z.number().optional(),
    photoName: z.string().max(500).optional(),
    primaryType: z.string().max(100).optional(),
    googleMapsUri: z.string().max(500).optional(),
  })
  .strict();

const actorSchema = z.union([
  z.object({ kind: z.literal("user"), id: z.string().uuid() }),
  z.object({ kind: z.literal("guest"), id: z.string().min(1).max(100) }),
]);

const stopPayload = z.object({
  id: z.string().min(1).max(200),
  placeId: z.string().min(1).max(300),
  category: z.enum(CATEGORIES),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  sortKey: z.number().finite(),
  status: z.enum(["candidate", "confirmed"]),
  source: z.enum(["recommend", "search"]),
  moodScore: z.number().nullable(),
  note: z.string().max(NOTE_MAX).nullable(),
  addedBy: actorSchema.nullable(),
  voters: z.array(z.string().regex(/^[ug]:.+/).max(120)).max(100),
  display: displaySchema.nullable(),
});

const dayPayload = z.object({
  id: z.string().min(1).max(200),
  dayIndex: z.number().int().min(1).max(MAX_TRIP_DAYS),
  date: dateString.nullable(),
  memo: z.string().max(NOTE_MAX).nullable(),
  stops: z.array(stopPayload).max(STOPS_PER_DAY_MAX),
});

export const savePayloadSchema = z
  .object({
    title: z.string().trim().min(1).max(TITLE_MAX),
    base: latLng,
    startDate: dateString,
    endDate: dateString,
    moodIds: z.array(z.string().max(50)).max(20),
    defaultRadiusM: z.number().int().min(100).max(50000),
    days: z.array(dayPayload).min(1).max(MAX_TRIP_DAYS),
  })
  .refine((t) => t.endDate >= t.startDate, { message: "endDate before startDate" })
  .refine((t) => new Set(t.days.map((d) => d.dayIndex)).size === t.days.length, { message: "duplicate dayIndex" });

export type SavePayload = z.infer<typeof savePayloadSchema>;

export function displayOf(place: Place): SavePayload["days"][number]["stops"][number]["display"] {
  const display = {
    name: place.name,
    rating: place.rating,
    userRatingCount: place.userRatingCount,
    priceLevel: place.priceLevel,
    photoName: place.photoName,
    primaryType: place.primaryType,
    googleMapsUri: place.googleMapsUri,
  };
  const kept = Object.fromEntries(Object.entries(display).filter(([, v]) => v !== undefined));
  return Object.keys(kept).length > 0 ? kept : null;
}

/** 편집기 Trip → 저장 요청 본문. */
export function tripToPayload(trip: Trip): SavePayload {
  return {
    title: trip.title,
    base: trip.base,
    startDate: trip.startDate,
    endDate: trip.endDate,
    moodIds: trip.moodIds,
    defaultRadiusM: trip.defaultRadiusM,
    days: trip.days.map((day) => ({
      id: day.id,
      dayIndex: day.dayIndex,
      date: day.date,
      memo: day.memo,
      stops: day.stops.map((stop) => ({
        id: stop.id,
        placeId: stop.place.placeId,
        category: stop.place.category,
        lat: stop.place.location.lat,
        lng: stop.place.location.lng,
        sortKey: stop.sortKey,
        status: stop.status,
        source: stop.source,
        moodScore: stop.moodScore,
        // 들를 시각은 DB 칸이 생기기 전까지 메모 앞 표식으로 함께 저장한다(modules/trip/visitTime.ts)
        note: encodeNote(stop.note, stop.visitTime),
        addedBy: stop.addedBy,
        voters: stop.voters,
        display: displayOf(stop.place),
      })),
    })),
  };
}

// ── 불러오기 ─────────────────────────────────────────────────────

const loadedStop = z.object({
  id: z.string(),
  placeId: z.string(),
  category: z.string(),
  lat: z.number(),
  lng: z.number(),
  sortKey: z.coerce.number(),
  status: z.enum(["candidate", "confirmed"]),
  source: z.enum(["recommend", "search"]),
  moodScore: z.coerce.number().nullable(),
  note: z.string().nullable(),
  addedBy: actorSchema.nullable(),
  voters: z.array(z.string()),
  display: z.record(z.unknown()).nullable(),
});

const loadedTripSchema = z.object({
  id: z.string(),
  title: z.string(),
  ownerGuestId: z.string().nullable(),
  base: latLng,
  startDate: z.string(),
  endDate: z.string(),
  moodIds: z.array(z.string()),
  defaultRadiusM: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  members: z.array(
    z.object({
      guestId: z.string().nullable(),
      userId: z.string().nullable(),
      role: z.enum(["owner", "editor", "viewer"]),
      displayName: z.string(),
      joinedAt: z.string(),
    }),
  ),
  days: z.array(
    z.object({
      id: z.string(),
      dayIndex: z.number(),
      date: z.string().nullable(),
      memo: z.string().nullable(),
      stops: z.array(loadedStop),
    }),
  ),
});

export type LoadedTrip = z.infer<typeof loadedTripSchema>;

/** 만료돼서 이름을 보여줄 수 없는 장소에 쓰는 이름. 지어내지 않고 사정을 말한다. */
export const EXPIRED_PLACE_NAME = "장소 정보를 다시 불러와야 해요";

function categoryOf(value: string): Category {
  return (CATEGORIES as readonly string[]).includes(value) ? (value as Category) : "other";
}

function pick<T>(record: Record<string, unknown> | null, key: string, type: "string" | "number"): T | undefined {
  const value = record?.[key];
  return typeof value === type ? (value as T) : undefined;
}

/** load_trip() 결과 → 편집기 Trip. 모양이 틀리면 던진다(서버가 500 으로 바꾼다). */
export function loadedToTrip(raw: unknown): { trip: Trip; loaded: LoadedTrip } {
  const loaded = loadedTripSchema.parse(raw);
  const days: Day[] = loaded.days.map((day) => ({
    id: day.id,
    tripId: loaded.id,
    dayIndex: day.dayIndex,
    date: day.date,
    memo: day.memo,
    totalDistM: null,
    stops: day.stops.map((s): Stop => {
      const d = s.display;
      return {
        id: s.id,
        dayId: day.id,
        place: {
          placeId: s.placeId,
          category: categoryOf(s.category),
          location: { lat: s.lat, lng: s.lng },
          name: pick<string>(d, "name", "string") ?? (d ? undefined : EXPIRED_PLACE_NAME),
          rating: pick<number>(d, "rating", "number"),
          userRatingCount: pick<number>(d, "userRatingCount", "number"),
          priceLevel: pick<number>(d, "priceLevel", "number"),
          photoName: pick<string>(d, "photoName", "string"),
          primaryType: pick<string>(d, "primaryType", "string"),
          googleMapsUri: pick<string>(d, "googleMapsUri", "string"),
        },
        sortKey: s.sortKey,
        status: s.status,
        source: s.source,
        moodScore: s.moodScore,
        // 메모 앞 시각 표식을 떼어 visitTime 으로(저장 쪽 encodeNote 의 짝)
        ...decodeNote(s.note),
        addedBy: s.addedBy as ActorRef | null,
        voters: s.voters,
      };
    }),
  }));
  return {
    loaded,
    trip: {
      id: loaded.id,
      title: loaded.title,
      base: loaded.base,
      startDate: loaded.startDate,
      endDate: loaded.endDate,
      moodIds: loaded.moodIds as Trip["moodIds"],
      defaultRadiusM: loaded.defaultRadiusM,
      createdAt: loaded.createdAt,
      days,
    },
  };
}

/** 이 게스트가 이 여행에서 가진 권한. 아무 관계가 없으면 null(=볼 수 없음). */
export function roleForGuest(loaded: Pick<LoadedTrip, "ownerGuestId" | "members">, guestId: string | null): TripRole | null {
  if (!guestId) return null;
  if (loaded.ownerGuestId === guestId) return "owner";
  return loaded.members.find((m) => m.guestId === guestId)?.role ?? null;
}

// ── 저장 뒤 ──────────────────────────────────────────────────────

export interface SaveResponse {
  id: string;
  updatedAt: string;
  /** 옛 id → 새 uuid. 바뀌지 않은 것도 들어 있다. */
  dayIds: Record<string, string>;
  stopIds: Record<string, string>;
}

/** 저장 결과의 id 매핑을 편집기 상태에 반영한다. 매핑에 없는 id 는 그대로 둔다. */
export function applyIdMap(trip: Trip, result: Pick<SaveResponse, "id" | "dayIds" | "stopIds">): Trip {
  return {
    ...trip,
    id: result.id,
    days: trip.days.map((day) => {
      const dayId = result.dayIds[day.id] ?? day.id;
      return {
        ...day,
        id: dayId,
        tripId: result.id,
        stops: day.stops.map((stop) => ({ ...stop, id: result.stopIds[stop.id] ?? stop.id, dayId })),
      };
    }),
  };
}

/** 사진처럼 방문지 id 로 묶인 브라우저 쪽 자료를 옮길 때 쓰는 [옛 id, 새 id] 목록(바뀐 것만). */
export function changedStopIds(stopIds: Record<string, string>): Array<[string, string]> {
  return Object.entries(stopIds).filter(([from, to]) => from !== to);
}
