// [설정] 앱 안에서 입력받는 API 키들의 명세. (S1)
//
// 서버/클라이언트 양쪽에서 import 하므로 **여기에는 비밀값도, node 모듈도 들어오면 안 된다.**
// 실제 값 읽기/쓰기는 서버 전용 `keyStore.ts` 가 담당한다.

/** 앱이 관리하는 키 식별자. */
export type KeyId =
  | "GOOGLE_MAPS_BROWSER_KEY"
  | "GOOGLE_MAPS_MAP_ID"
  | "GOOGLE_PLACES_API_KEY"
  | "GOOGLE_ROUTES_API_KEY"
  | "KMA_AUTH_KEY"
  | "YOUTUBE_API_KEY";

export interface KeySpec {
  id: KeyId;
  /** 화면에 보일 이름. */
  label: string;
  /** 이게 없으면 무엇이 안 되는지. */
  purpose: string;
  /** 런타임 저장소에 값이 없을 때 폴백으로 읽는 환경변수 이름. */
  envName: string;
  /**
   * true면 브라우저로 절대 내려보내지 않는다(마스킹해서 상태만 노출).
   * 지도 브라우저 키·Map ID는 어차피 브라우저에 노출되는 값이라 false.
   */
  secret: boolean;
  /** 서버에서 실제 API를 호출해 유효성을 확인할 수 있는가. */
  testable: boolean;
  /** 어디서 발급받는지. */
  howTo: string;
  placeholder: string;
}

export const KEY_SPECS: readonly KeySpec[] = [
  {
    id: "GOOGLE_MAPS_BROWSER_KEY",
    label: "Google 지도 — 브라우저 키",
    purpose: "지도 화면이 뜨지 않습니다.",
    envName: "NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY",
    secret: false,
    testable: false,
    howTo:
      "Google Cloud 콘솔 → API 및 서비스 → 사용자 인증 정보 → API 키. " +
      "애플리케이션 제한은 'HTTP 리퍼러'로 두고 http://localhost:3000/* 를 허용하세요.",
    placeholder: "AIzaSy...",
  },
  {
    id: "GOOGLE_MAPS_MAP_ID",
    label: "Google 지도 — Map ID",
    purpose: "비워두면 Google 데모 스타일로 표시됩니다(동작은 합니다).",
    envName: "NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID",
    secret: false,
    testable: false,
    howTo: "Google Cloud 콘솔 → 지도 관리 → 지도 ID 만들기(Vector 선택).",
    placeholder: "b9ddcc...",
  },
  {
    id: "GOOGLE_PLACES_API_KEY",
    label: "Google 장소 — 서버 키",
    purpose: "장소 검색·추천·사진을 불러오지 못합니다.",
    envName: "GOOGLE_PLACES_API_KEY",
    secret: true,
    testable: true,
    howTo:
      "위 브라우저 키와 **별개의 키**를 하나 더 만드세요. " +
      "Places API (New)만 허용하고, 애플리케이션 제한은 '없음' 또는 IP 제한으로 둡니다. " +
      "(리퍼러 제한 키는 서버 호출에서 거부됩니다)",
    placeholder: "AIzaSy...",
  },
  {
    id: "GOOGLE_ROUTES_API_KEY",
    label: "Google 경로 — 서버 키 (선택)",
    purpose:
      "없어도 이동시간은 나옵니다(직선거리 추정). 넣으면 실제 도보·차 경로로 바뀝니다.",
    envName: "GOOGLE_ROUTES_API_KEY",
    secret: true,
    testable: true,
    howTo:
      "비워 두면 위 '장소 — 서버 키' 로 시도합니다 — 그 키에 Routes API 를 함께 허용했다면 " +
      "여기는 비워 두면 됩니다. 키를 나누고 싶을 때만 Routes API 전용 키를 만들어 넣으세요. " +
      "(리퍼러 제한 키는 서버 호출에서 거부됩니다)",
    placeholder: "AIzaSy...",
  },
  {
    id: "KMA_AUTH_KEY",
    label: "기상청 — API 허브 인증키 (선택)",
    purpose:
      "없어도 날씨는 나옵니다(Open-Meteo, 16일치). 넣으면 3일 이내만 기상청 값으로 더 정확해집니다.",
    envName: "KMA_AUTH_KEY",
    secret: true,
    testable: true,
    howTo:
      "넣지 않아도 됩니다 — 날씨는 Open-Meteo 로 이미 동작합니다. " +
      "더 정확한 국내 단기예보를 원하면: apihub.kma.go.kr 로그인 → 마이페이지 인증키 확인 → " +
      "'단기예보 조회'를 활용신청(구역 조회가 아니라 **예보 조회** 항목이어야 합니다). " +
      "승인 전에는 403 이 납니다. 확인은 `npm run check:kma`.",
    placeholder: "발급받은 authKey",
  },
  {
    id: "YOUTUBE_API_KEY",
    label: "YouTube — Data API 키 (선택)",
    purpose: "유튜버 검색(그 유튜버가 다녀간 맛집 찾기)이 동작하지 않습니다.",
    envName: "YOUTUBE_API_KEY",
    secret: true,
    testable: true,
    howTo:
      "Google Cloud 콘솔 → API 및 서비스 → 라이브러리에서 'YouTube Data API v3' 사용 설정 → " +
      "사용자 인증 정보 → API 키. 서버에서만 쓰므로 애플리케이션 제한은 '없음' 또는 IP 제한, " +
      "API 제한은 YouTube Data API v3 만 허용하세요. 무료 한도는 하루 10,000 단위(검색 1번 = 100).",
    placeholder: "AIzaSy...",
  },
] as const;

export function specOf(id: KeyId): KeySpec {
  const found = KEY_SPECS.find((s) => s.id === id);
  if (!found) throw new Error(`알 수 없는 키: ${id}`);
  return found;
}

/** 값이 저장돼 있는지 화면에 보여줄 때 쓰는 마스킹. 원문 복원이 불가능해야 한다. */
export function maskValue(value: string): string {
  const v = value.trim();
  if (v.length === 0) return "";
  if (v.length <= 8) return "•".repeat(v.length);
  return `${v.slice(0, 4)}${"•".repeat(Math.min(v.length - 8, 12))}${v.slice(-4)}`;
}

/** 어디서 온 값인지. */
export type KeySource = "store" | "env" | "none";

export interface KeyStatus {
  id: KeyId;
  source: KeySource;
  /** secret=true 면 마스킹된 값, false 면 원문. 값이 없으면 "". */
  preview: string;
  length: number;
}

/**
 * 앱 진입 관문을 건너뛴 표시용 쿠키 이름. 세션 쿠키라 브라우저를 닫으면 다시 묻는다.
 *
 * 왜 여기 있나: 클라이언트 컴포넌트도 이 값을 써야 한다.
 *   `gate.ts` 에 두면 거기서 `keyStore.ts`(node:fs)까지 딸려와 클라이언트 번들이 깨진다.
 */
export const SKIP_COOKIE = "omc_setup_skipped";
