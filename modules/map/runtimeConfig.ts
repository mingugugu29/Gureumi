// [지도표시] 브라우저가 쓸 지도 설정을 **런타임에** 해석한다. (S1)
//
// 왜 필요한가: NEXT_PUBLIC_* 는 빌드 시점에 번들에 박히는 값이라,
//   앱 설정 화면에서 키를 입력해도 반영되지 않는다.
//   그래서 개발 환경에서는 서버의 /api/settings/public-keys 를 먼저 물어본다.
//
// 🔒 여기서 다루는 값은 둘 다 **공개 값**이다.
//   브라우저 키는 어차피 <script src> 에 실려 나가며, 실제 보호는
//   Google Cloud 의 HTTP 리퍼러 제한이 담당한다(값을 숨겨서 지키는 게 아니다).

/** Map ID가 없을 때 쓰는 Google 데모 ID. 지도는 뜨지만 커스텀 스타일은 없다. */
export const DEMO_MAP_ID = "DEMO_MAP_ID";

export interface MapRuntimeConfig {
  browserKey: string | null;
  mapId: string;
}

let cached: Promise<MapRuntimeConfig> | null = null;

function fromEnv(): MapRuntimeConfig {
  const key = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY ?? "").trim();
  const mapId = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? "").trim();
  return { browserKey: key.length > 0 ? key : null, mapId: mapId || DEMO_MAP_ID };
}

/**
 * 지도 설정을 1회만 해석해 캐시한다.
 * 배포본은 빌드에 박힌 환경변수를 바로 쓰고(요청 1회 절약),
 * 개발 환경은 설정 화면 값이 우선이므로 서버에 물어본다.
 */
export function getMapConfig(): Promise<MapRuntimeConfig> {
  if (cached) return cached;

  cached = (async () => {
    const env = fromEnv();
    if (process.env.NODE_ENV === "production" && env.browserKey) return env;

    try {
      const res = await fetch("/api/settings/public-keys", { cache: "no-store" });
      if (!res.ok) return env;
      const json = (await res.json()) as {
        browserKey?: string | null;
        mapId?: string | null;
      };
      return {
        browserKey: json.browserKey?.trim() || env.browserKey,
        mapId: json.mapId?.trim() || env.mapId,
      };
    } catch {
      // 서버를 못 불러도 환경변수로 동작할 수 있으면 동작시킨다.
      return env;
    }
  })();

  return cached;
}

/** 설정 화면에서 키를 바꾼 뒤, 다음 지도 로드가 새 값을 쓰게 한다. */
export function resetMapConfigCache(): void {
  cached = null;
}
