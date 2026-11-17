// [커뮤니티] 올리는 글의 규칙 — 화면과 서버가 같이 쓴다. (2026-11-17, 단계 F 첫 조각)
//
// 순수함수만. 화면은 버튼을 막는 데, 서버는 거부하는 데 쓴다 — 둘이 같은 규칙이어야 한다.
// 루트(장소 순서)는 여기 없다: 서버가 DB 의 저장된 여행에서 직접 뜬다(0009 create_shared_route).
import { cleanText } from "@/modules/party/text";
import { NICKNAME_FALLBACK, normalizeNickname } from "@/modules/party/identity";
import { COMMUNITY_THEMES, type CommunityTheme } from "./sampleRoutes";
import { displayOf } from "@/modules/trip/tripRows";
import { sortStops } from "@/modules/trip/reorder";
import type { Day } from "@/types";

export const TITLE_MAX = 60;
export const REGION_MAX = 30;
export const BODY_MAX = 1000;
export const THEMES_MAX = 5;
export const PHOTOS_MAX = 6;
/** 서버가 받는 사진 한 장 상한. 브라우저가 긴 변 1600px JPEG 로 줄여 보내므로 보통 300~600KB. */
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
/** 브라우저에서 줄일 때 긴 변. */
export const PHOTO_LONG_EDGE = 1600;
export const PHOTO_BUCKET = "community-photos";

export interface PostInput {
  title: string;
  region: string;
  themes: string[];
  body: string;
  authorName: string;
}

export interface CleanPost {
  title: string;
  region: string;
  themes: CommunityTheme[];
  body: string;
  authorName: string;
}

const len = (s: string) => Array.from(s).length;

/** 글 본문 정리 — 줄바꿈은 남기고(최대 2줄 연속), 줄마다 공백·보이지 않는 문자를 정돈한다. */
export function cleanBody(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => cleanText(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 올리기 전 검사. 문제가 있으면 첫 문제 한 줄. */
export function checkPost(input: PostInput): { value: CleanPost } | { error: string } {
  const title = cleanText(input.title);
  const region = cleanText(input.region);
  const body = cleanBody(input.body);
  if (!title) return { error: "제목을 적어 주세요" };
  if (len(title) > TITLE_MAX) return { error: `제목은 ${TITLE_MAX}자까지예요` };
  if (!region) return { error: "지역을 적어 주세요" };
  if (len(region) > REGION_MAX) return { error: `지역은 ${REGION_MAX}자까지예요` };
  if (len(body) > BODY_MAX) return { error: `글은 ${BODY_MAX}자까지예요` };
  const themes = [...new Set(input.themes)].filter((t): t is CommunityTheme =>
    (COMMUNITY_THEMES as string[]).includes(t),
  );
  if (themes.length !== new Set(input.themes).size) return { error: "모르는 테마가 있어요" };
  if (themes.length > THEMES_MAX) return { error: `테마는 ${THEMES_MAX}개까지 골라 주세요` };
  const authorName = normalizeNickname(input.authorName) || NICKNAME_FALLBACK;
  return { value: { title, region, themes, body, authorName } };
}

/** 파일 앞 몇 바이트로 진짜 그림인지 본다 — 이름·Content-Type 은 보내는 쪽이 아무렇게나 적을 수 있다. */
export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export const EXT_OF = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** 버킷 안 사진 경로 모양 — 무작위 uuid + 확장자(0009 community_photos_path_shape 와 같다). */
export function isPhotoPath(path: unknown): path is string {
  return typeof path === "string" && /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path);
}

/** 가짜 장소 — 예시 여행(mock_)과 키 없을 때의 추천 샘플(sample_). 공개 글에 실리면 안 된다. */
export function isFakePlaceId(placeId: string): boolean {
  return /^(mock_|sample_)/.test(placeId);
}

export interface SharedStopPayload {
  placeId: string;
  category: "restaurant" | "cafe" | "activity" | "other";
  lat: number;
  lng: number;
  display: ReturnType<typeof displayOf>;
}

/**
 * 화면의 Day 들 → 올릴 루트(Day 순서, Day 안은 sortKey 순서). 가짜 장소는 빼고 몇 곳 뺐는지 센다.
 * 미리보기 이름도 같이 — 시트가 "이렇게 올라가요"를 보여 준다.
 */
export function routeForShare(days: readonly Day[]): {
  days: SharedStopPayload[][];
  names: string[][];
  skipped: number;
} {
  let skipped = 0;
  const ordered = [...days].sort((a, b) => a.dayIndex - b.dayIndex);
  const kept = ordered.map((d) =>
    sortStops([...d.stops]).filter((s) => {
      if (isFakePlaceId(s.place.placeId)) {
        skipped += 1;
        return false;
      }
      return true;
    }),
  );
  return {
    days: kept.map((stops) =>
      stops.map((s) => ({
        placeId: s.place.placeId,
        category: s.place.category,
        lat: s.place.location.lat,
        lng: s.place.location.lng,
        display: displayOf(s.place),
      })),
    ),
    names: kept.map((stops) => stops.map((s) => s.place.name ?? "장소")),
    skipped,
  };
}

/** 화면에 보이는 올린 글. 서버 목록 응답과 같은 모양. */
export interface SharedRouteView {
  id: string;
  title: string;
  region: string;
  themes: string[];
  body: string;
  authorName: string;
  mine: boolean;
  createdAt: string;
  dayCount: number;
  stopCount: number;
  /** Day 별 장소. name 이 null 이면 표시 정보가 만료됐다(다시 불러와야 함). */
  days: { placeId: string; category: string | null; name: string | null }[][];
  /** 사진 공개 URL(순서대로) */
  photos: string[];
}

/** 올린 지 얼마나 됐는지 — "방금", "3분 전", "5시간 전", "11.14". */
export function postedLabel(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const min = Math.floor((now - t) / 60_000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`;
  const d = new Date(t);
  return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}
