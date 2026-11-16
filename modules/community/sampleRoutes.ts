// [커뮤니티] 예시 게시물 — 실제 올리기(단계 F) 전에 화면이 어떻게 보일지 보여 주는 **가짜 데이터**. (2026-11-16 오너 요청)
//
// ⚠️ 진짜 사용자 글이 아니다. 화면에도 "예시"라고 적는다. 닉네임은 지어낸 것, 장소는 누구나 아는 관광지 이름만.
// 단계 F 에서 서버(shared_routes)가 생기면 이 파일 대신 API 를 읽는다 — 모양(CommunityRoute)은 그대로 쓴다.
// 계획: 08_기획_v3 §F — 공개 범위는 루트 + 고른 기록 글(사진·메모·예산·일행 이름 제외).

export type CommunityTheme = "맛집" | "카페" | "산책" | "역사" | "바다" | "야경" | "데이트";

export interface CommunityRoute {
  id: string;
  title: string;
  region: string;
  themes: CommunityTheme[];
  author: string;
  /** 올린 날(YYYY-MM-DD) — 최신순 정렬 기준 */
  postedAt: string;
  days: number;
  /** Day 별 장소 이름(순서대로) — 카드에는 Day1 만, 상세에서 전부 */
  route: string[][];
  /** 고른 기록 글 한두 줄 */
  excerpt: string;
  likes: number;
  saves: number;
  comments: number;
}

export const COMMUNITY_THEMES: CommunityTheme[] = ["맛집", "카페", "산책", "역사", "바다", "야경", "데이트"];

export const SAMPLE_ROUTES: CommunityRoute[] = [
  {
    id: "sample-jeonju",
    title: "전주 1박2일, 한옥마을 천천히 걷기",
    region: "전주",
    themes: ["역사", "맛집", "산책"],
    author: "느린여행자",
    postedAt: "2026-11-14",
    days: 2,
    route: [
      ["전주 한옥마을", "전동성당", "경기전", "남부시장"],
      ["오목대", "전주 향교", "자만벽화마을"],
    ],
    excerpt: "오목대는 해 질 녘에 가세요. 한옥 지붕이 한눈에 들어와요.",
    likes: 128,
    saves: 54,
    comments: 12,
  },
  {
    id: "sample-gyeongju",
    title: "경주 황리단길 + 야경 코스",
    region: "경주",
    themes: ["야경", "카페", "역사"],
    author: "달밤산책",
    postedAt: "2026-11-12",
    days: 2,
    route: [
      ["황리단길", "대릉원", "첨성대", "동궁과 월지"],
      ["불국사", "석굴암"],
    ],
    excerpt: "동궁과 월지는 해 지고 30분 뒤가 제일 예뻐요. 첨성대에서 걸어갈 만해요.",
    likes: 214,
    saves: 97,
    comments: 23,
  },
  {
    id: "sample-gangneung",
    title: "강릉 바다 보면서 커피 한 잔",
    region: "강릉",
    themes: ["바다", "카페"],
    author: "커피는라떼",
    postedAt: "2026-11-10",
    days: 1,
    route: [["안목해변 커피거리", "경포해변", "경포대", "오죽헌"]],
    excerpt: "안목은 2층 창가 자리가 핵심. 경포대까지 해변 따라 걸었어요.",
    likes: 96,
    saves: 61,
    comments: 8,
  },
  {
    id: "sample-busan",
    title: "부산 해운대에서 광안리까지",
    region: "부산",
    themes: ["바다", "야경", "맛집"],
    author: "파도소리",
    postedAt: "2026-11-08",
    days: 2,
    route: [
      ["해운대해수욕장", "동백섬", "더베이101", "광안리해수욕장"],
      ["감천문화마을", "자갈치시장", "BIFF광장"],
    ],
    excerpt: "광안대교 불 켜지는 시간 맞춰서 광안리 도착하면 딱이에요.",
    likes: 187,
    saves: 88,
    comments: 19,
  },
  {
    id: "sample-seoul",
    title: "서울 성수 카페 투어 데이트",
    region: "서울",
    themes: ["데이트", "카페"],
    author: "성수동주민",
    postedAt: "2026-11-05",
    days: 1,
    route: [["서울숲", "성수 카페거리", "뚝섬한강공원"]],
    excerpt: "서울숲 먼저 걷고 카페는 오후에. 한강공원에서 노을 보며 마무리.",
    likes: 73,
    saves: 40,
    comments: 5,
  },
  {
    id: "sample-jeju",
    title: "제주 동쪽 2박3일 드라이브",
    region: "제주",
    themes: ["바다", "산책"],
    author: "귤밭옆집",
    postedAt: "2026-11-02",
    days: 3,
    route: [
      ["함덕해수욕장", "만장굴", "월정리해변"],
      ["성산일출봉", "섭지코지", "광치기해변"],
      ["비자림", "사려니숲길"],
    ],
    excerpt: "성산일출봉은 아침 일찍! 사려니숲길은 비 온 다음 날이 제일 좋았어요.",
    likes: 241,
    saves: 132,
    comments: 31,
  },
];

export type CommunitySort = "latest" | "popular";

/** 검색어(제목·지역·장소·글쓴이)·지역·테마로 거르고 정렬한다. 순수함수 — 테스트 대상. */
export function filterRoutes(
  routes: readonly CommunityRoute[],
  { query = "", region = null, theme = null, sort = "latest" }: {
    query?: string;
    region?: string | null;
    theme?: CommunityTheme | null;
    sort?: CommunitySort;
  },
): CommunityRoute[] {
  const q = query.trim().toLowerCase();
  const out = routes.filter((r) => {
    if (region && r.region !== region) return false;
    if (theme && !r.themes.includes(theme)) return false;
    if (!q) return true;
    const hay = [r.title, r.region, r.author, ...r.route.flat()].join(" ").toLowerCase();
    return hay.includes(q);
  });
  return out.sort((a, b) =>
    sort === "popular" ? b.likes + b.saves * 2 - (a.likes + a.saves * 2) : b.postedAt.localeCompare(a.postedAt),
  );
}

/** 예시 글에 있는 지역 목록(중복 없이, 처음 나온 순서). */
export function routeRegions(routes: readonly CommunityRoute[]): string[] {
  return [...new Set(routes.map((r) => r.region))];
}
