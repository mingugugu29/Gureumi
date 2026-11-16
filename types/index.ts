// 도메인 타입 (UI/네트워크 비의존). 인터뷰 spec Ontology + 계획 §4 데이터모델 기반.

/**
 * 우리 분류 카테고리 — 코스 3슬롯 순서와 동일하게 고정(맛집→카페→놀거리).
 *
 * `other` 는 **직접 검색으로 담은 장소** 전용이다(V5-d). 기차역·숙소·병원처럼
 *   우리 3분류에 속하지 않는 곳을 "놀거리"로 둔갑시키지 않으려고 둔다 —
 *   마이그레이션 0004 의 주석("직접 검색 … places.category 에 'other' 허용")과 같은 자리다.
 *
 * ⚠️ 추천(v1 코스·Nearby)은 `other` 를 **만들지 않는다.** 추천 경로는 여전히
 *   COURSE_CATEGORY_ORDER 3종만 돌므로, Record<Category,…> 에 other 를 넣어도
 *   그쪽 동작은 바뀌지 않는다(값이 안 생기고 안 읽힌다).
 */
export type Category = "restaurant" | "cafe" | "activity" | "other";

/**
 * 추천이 다루는 카테고리 — `other` 를 뺀 3종.
 *
 * 왜 따로 두나: 추천/코스 쪽 자료구조는 `Record<Category, …>` 로 "모든 카테고리"를
 *   요구하는데, 거기에 `other` 가 들어가면 **추천이 만들지도 않을 칸**을 호출부마다
 *   `other: []` 로 채워 넣어야 한다. 빈 칸을 의무로 만들면, 나중에 읽는 사람이
 *   "추천도 other 를 내나?" 하고 헷갈린다. 타입으로 "안 낸다"고 못박는 쪽이 낫다.
 */
export type CourseCategory = Exclude<Category, "other">;

/** 무드 5종 식별자(MVP 확정). */
export type MoodId = "quiet" | "aesthetic" | "study" | "nightview" | "value";

/** 무드 적합도 신뢰도 밴드 — 절대 단정하지 않고 "근사치"로 솔직 표시(AC-5). */
export type ConfidenceBand = "low" | "mid" | "high";

/** 위경도 좌표. */
export interface LatLng {
  lat: number;
  lng: number;
}

/** 무드 정의(시드). */
export interface Mood {
  id: MoodId;
  labelKo: string;
  emoji: string | null;
  sortOrder: number;
}

/**
 * 표시용 장소.
 * 주의: place_id 외 필드는 Google 콘텐츠이므로 영구 저장하지 않고
 * 표시 시점 호출 또는 places_cache(TTL ≤ 30일)에서만 제공한다.
 */
export interface Place {
  placeId: string;
  category: Category;
  location: LatLng;
  /** Google place types (무드 스코어링 신호). 영구 저장 금지 — 표시/계산용. */
  types?: string[];
  primaryType?: string;
  // ── 아래는 표시용(캐시/실시간). 영구 저장 금지 ──
  name?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: number;
  /** Google 사진 미디어 resource name(`places/{id}/photos/{ref}`). 실 이미지는 서버 프록시로 표시(키 보호). */
  photoName?: string;
  openingHours?: string[];
  googleMapsUri?: string;
}

/** 장소에 대한 무드 점수 결과(근사치). */
export interface MoodScore {
  moodId: MoodId;
  /** 0~1 정규화 점수. */
  score: number;
  confidence: ConfidenceBand;
  /** "조용할 가능성 높음" 같은 솔직표시 문구. */
  label: string;
}

/**
 * 코스 한 슬롯(고정 순서: 0=맛집, 1=카페, 2=놀거리).
 * @deprecated v2(여행 루트)에서는 Day당 개수 자유인 {@link Stop}으로 대체된다.
 *   v2 편집기(V3~V4)가 동작하기 시작하면 이 타입과 v1 코스 경로를 함께 제거한다.
 */
export interface CourseSlot {
  slotOrder: 0 | 1 | 2;
  category: Category;
  place: Place;
  moodScore: number | null;
  swapCount: number;
}

/**
 * 데이트 코스.
 * @deprecated v2에서는 {@link Trip} + {@link Day} 로 대체된다. (Day 1개 = 기존 Course 1개)
 */
export interface Course {
  id: string;
  anchor: LatLng;
  radiusM: number;
  moodIds: MoodId[];
  slots: CourseSlot[];
  /** 동선 총거리(m). */
  totalDistM: number | null;
  shareSlug: string | null;
  createdAt: string;
  savedAt: string | null;
}

/** 코스 선정용으로 스코어링된 후보(무드/거리/종합점수). */
export interface ScoredPlace {
  place: Place;
  /** 0~1 무드 종합 점수. */
  moodScore: number;
  /** 앵커(숙소)로부터의 직선거리(m). */
  distanceM: number;
  /** 랭킹 종합 점수. */
  score: number;
}

/** /api/course/recommend 응답. candidates는 클라이언트 swap 재사용(추가 호출 0). */
export interface RecommendResult {
  course: Course;
  emptyCategories: Category[];
  candidatesByCategory: Record<Category, ScoredPlace[]>;
}

// ════════════════════════════════════════════════════════════════
// v2 — 여행 루트 플래너 + 일행 협업
// (기획서 07_제품기획_v2_여행루트_일행.md §6 / 마이그레이션 0004_trip_day_stop.sql)
//
// v1(Course/CourseSlot)과 당분간 공존한다. v2 편집기가 동작하면 v1을 제거한다.
// ════════════════════════════════════════════════════════════════

/** 일행 권한. 초대 링크로는 owner를 줄 수 없다(오너 탈취 방지). */
export type TripRole = "owner" | "editor" | "viewer";

/** 방문지 상태 — 아직 후보인지, 확정인지. */
export type StopStatus = "candidate" | "confirmed";

/** 방문지가 담긴 경로 — 우리 추천인지, 사용자가 직접 검색했는지. */
export type StopSource = "recommend" | "search";

/**
 * 사람 식별자. 로그인 사용자이거나 게스트다.
 * DB의 voter_key(`u:<id>` / `g:<id>`)로 직렬화된다.
 */
export type ActorRef =
  | { kind: "user"; id: string }
  | { kind: "guest"; id: string };

/** Day 안의 방문지 한 곳. v1 CourseSlot(3슬롯 고정)의 후계. */
export interface Stop {
  id: string;
  dayId: string;
  place: Place;
  /**
   * 순서. 정수가 아니라 소수인 이유 = fractional index.
   * 1과 2 사이 삽입 = 1.5 한 행만 쓰면 되므로 동시편집 충돌이 없다.
   * 값이 겹칠 수 있으므로 표시 정렬은 항상 (sortKey, id) 두 키로 한다.
   */
  sortKey: number;
  status: StopStatus;
  source: StopSource;
  /** 담긴 시점의 무드 적합 점수(근사치). 직접 검색이면 null. */
  moodScore: number | null;
  note: string | null;
  /** 담은 사람. 계정 삭제 시 null이 될 수 있다. */
  addedBy: ActorRef | null;
  /**
   * 👍 를 누른 사람들의 voter_key(`u:<id>` / `g:<id>`).
   * DB 의 stop_votes 한 묶음과 같다 — select voter_key from stop_votes where stop_id = $1.
   *
   * 수(count)와 "내가 눌렀나"를 같이 들지 않는다. 세 값을 나란히 두면
   *   언젠가 한쪽만 갱신되어 "4명이라는데 이름은 세 개"가 된다.
   *   둘 다 modules/party/votes.ts 에서 계산한다.
   */
  voters: string[];
  /**
   * 들를 시각 `HH:MM`(선택). 여행 만들기 달력 팝업에서 "10:00 전주 한옥마을"처럼 적은 것. (2026-11-16)
   * ⚠️ 아직 DB 칸이 없다 — 0007(시간표) 마이그레이션 전까지는 화면·초안에만 있고 저장하면 빠진다.
   */
  visitTime?: string;
}

/** 여행의 하루. Day 1개 = v1의 Course 1개. */
export interface Day {
  id: string;
  tripId: string;
  /** 1부터 시작 (Day1, Day2 …). */
  dayIndex: number;
  /** 미정일 수 있다. `YYYY-MM-DD`. */
  date: string | null;
  memo: string | null;
  stops: Stop[];
  /** 방문지를 순서대로 이은 총 이동거리(m). 비어 있으면 null. */
  totalDistM: number | null;
}

/** 일행 한 명. */
export interface TripMember {
  id: string;
  tripId: string;
  displayName: string;
  actor: ActorRef;
  role: TripRole;
  joinedAt: string;
  /** 이 사람이 고른 구르미 "모양:색"(modules/companion/gurumiStyle). 안 골랐으면 null — 순서 기본값을 쓴다. */
  gurumi?: string | null;
}

/**
 * 초대 링크.
 * 원본 토큰은 발급 순간 한 번만 노출되고 DB엔 해시만 남는다 → `token`은 발급 응답에서만 채워진다.
 */
export interface TripInvite {
  id: string;
  tripId: string;
  role: Exclude<TripRole, "owner">;
  label: string | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  /** 발급 직후에만 존재. 이후 조회에서는 언제나 null. */
  token: string | null;
}

/** 여행 한 건. */
export interface Trip {
  id: string;
  title: string;
  /** 기준 위치(숙소/만나는 곳) — Trip당 1개. */
  base: LatLng;
  /** `YYYY-MM-DD`. */
  startDate: string;
  endDate: string;
  moodIds: MoodId[];
  defaultRadiusM: number;
  days: Day[];
  createdAt: string;
}

// ════════════════════════════════════════════════════════════════
// 날씨 (기상청 단기예보)
// ════════════════════════════════════════════════════════════════

/** 날씨 표현. 기상청 PTY(강수형태) + SKY(하늘상태)를 합쳐 만든다. */
export type WeatherCondition =
  | "clear" // 맑음
  | "partly" // 구름많음
  | "cloudy" // 흐림
  | "rain" // 비
  | "shower" // 소나기
  | "sleet" // 비/눈
  | "snow"; // 눈

/** 하루치 날씨 요약. */
export interface DayWeather {
  /** `YYYY-MM-DD`. */
  date: string;
  /**
   * 예보가 존재하는지. 단기예보는 약 3일치뿐이라 먼 여행 날짜는 false가 된다.
   * false일 때 값을 지어내지 않고 화면에서 "아직 예보 없음"으로 표시한다.
   */
  available: boolean;
  condition: WeatherCondition | null;
  tempMin: number | null;
  tempMax: number | null;
  /** 강수확률(%) — 그날 중 최대값. */
  pop: number | null;
}

/** "맞음/아니에요" 피드백(옵션C 데이터 수집 시드). */
export interface Feedback {
  placeId: string;
  courseId: string;
  moodId: MoodId | null;
  verdict: "match" | "mismatch";
}

/** KPI 산출용 이벤트 이름. */
export type EventName =
  | "course_generated"
  | "course_saved"
  | "course_shared"
  | "slot_swapped"
  | "feedback"
  | "nearby_cache"; // props.hit(boolean)로 캐시 히트율 산출(Nearby 비용 절감 효과 측정)
