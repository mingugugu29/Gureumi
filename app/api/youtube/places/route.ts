// [유튜버 맛집] 한 유튜버의 최근 영상 설명란에서 가게를 뽑아, 기준 위치 근처만 가까운 순으로.
//
// 흐름: 영상 100개 제목·설명(YouTube 3 단위) → 규칙으로 가게 뽑기 → 위치 찾기(Google 장소, 최대 20곳·5개씩, 하루 기억)
// 💰 메모리 레이트리밋은 서버리스 인스턴스마다 따로라 비용 상한을 보장하지 못한다 —
//   진짜 상한은 Google Cloud 콘솔의 API 할당량(Places·YouTube 하루 한도)으로 건다.
//   → 반경 안만 · 가까운 순. 응답에 영상 제목·id 를 실어 화면이 "○○ 영상에 나온 곳"과 원본 링크를 보여 준다.
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { channelVideos, findPlace, youtubeErrorResponse } from "@/lib/youtube";
import { extractFromVideos, searchQueryFor } from "@/modules/youtube/extractPlaces";
import { DEFAULT_RADIUS_KM, LOOKUP_CONCURRENCY, MAX_LOOKUPS, MAX_RADIUS_KM, lookupOrder, nearbyYoutubePlaces } from "@/modules/youtube/nearbyPlaces";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LIMIT = { limit: 20, windowMs: 60 * 60_000 };

const query = z.object({
  channelId: z.string().regex(/^UC[0-9A-Za-z_-]{20,30}$/),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(1).max(MAX_RADIUS_KM).default(DEFAULT_RADIUS_KM),
});

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const parsed = query.safeParse(Object.fromEntries(sp));
  if (!parsed.success) return NextResponse.json({ error: "요청 형식 오류" }, { status: 400 });
  const limited = rateLimit(`yt-pl:${clientIp(req)}`, LIMIT);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "잠시 후 다시 시도해 주세요" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }
  const { channelId, lat, lng, radiusKm } = parsed.data;
  const base = { lat, lng };
  try {
    const { title, videos } = await channelVideos(channelId);
    const candidates = lookupOrder(extractFromVideos(videos));
    const toLookup = candidates.slice(0, MAX_LOOKUPS);
    // 한꺼번에 20개를 쏘지 않고 5개씩 나눠 보낸다(비용 폭주·타임아웃 방지)
    type Entry = { candidate: (typeof toLookup)[number]; found: Awaited<ReturnType<typeof findPlace>>; approximate: boolean };
    const lookupOne = async (candidate: (typeof toLookup)[number]): Promise<Entry> => {
        const q = searchQueryFor(candidate);
        if (!q) return { candidate, found: null, approximate: false };
        try {
          // 이름만이면 기준 위치 근처를 먼저 본다. 주소가 있으면 주소가 위치를 정한다.
          return { candidate, found: await findPlace(q.query, q.approximate ? base : null), approximate: q.approximate };
        } catch (error) {
          if (error instanceof Error && "code" in error && (error as { code: string }).code === "no_places_key") throw error;
          return { candidate, found: null, approximate: q.approximate }; // 한 곳 실패로 전체를 버리지 않는다
        }
    };
    const entries: Entry[] = [];
    for (let i = 0; i < toLookup.length; i += LOOKUP_CONCURRENCY) {
      entries.push(...(await Promise.all(toLookup.slice(i, i + LOOKUP_CONCURRENCY).map(lookupOne))));
    }
    const places = nearbyYoutubePlaces(entries, base, radiusKm);
    const titleOf = new Map(videos.map((v) => [v.videoId, v.title]));
    return NextResponse.json({
      channelTitle: title,
      places: places.map((p) => ({ ...p, videos: p.videoIds.slice(0, 3).map((id) => ({ videoId: id, title: titleOf.get(id) ?? "" })) })),
      stats: {
        videosScanned: videos.length,
        candidates: candidates.length,
        lookedUp: toLookup.length,
        located: entries.filter((e) => e.found).length,
      },
    });
  } catch (error) {
    return youtubeErrorResponse(error);
  }
}
