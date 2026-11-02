// [지도표시] Google Maps JavaScript API 로더 (싱글턴). (Step 2 / S1 런타임 키)
// 브라우저용 도메인제한 키 사용. 키가 없으면 reject → 호출부에서 폴백 UI 표시.

import { getMapConfig, type MapRuntimeConfig } from "./runtimeConfig";
import { markMapAuthFailed } from "./authFailure";

let loadPromise: Promise<MapRuntimeConfig> | null = null;

const CALLBACK_NAME = "__omcInitGoogleMaps__";

/**
 * Maps JS API(+ places, marker 라이브러리)를 1회만 로드한다.
 * SSR에서는 호출 금지(useEffect 등 클라이언트에서만).
 *
 * 해석된 설정(Map ID 포함)을 함께 돌려준다 — 호출부가 환경변수를 직접 읽으면
 * 설정 화면에서 넣은 값이 무시되기 때문이다.
 */
export function loadGoogleMaps(): Promise<MapRuntimeConfig> {
  if (loadPromise) return loadPromise;

  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("loadGoogleMaps는 브라우저에서만 호출할 수 있습니다."),
    );
  }

  loadPromise = (async () => {
    const config = await getMapConfig();

    if (!config.browserKey) {
      throw new Error(
        "지도 브라우저 키가 설정되지 않았습니다. 설정 화면(/settings)에서 Google 지도 브라우저 키를 넣어주세요.",
      );
    }

    // 이미 로드된 경우(중복 스크립트 방지)
    if (window.google?.maps) return config;

    // 키가 거부되면 Google 이 이 전역 콜백을 부른다. 스크립트 로드는 성공하므로
    // 이것 말고는 실패를 알 방법이 없다(화면은 ready 인데 지도만 빈 칸).
    (window as unknown as Record<string, () => void>).gm_authFailure =
      markMapAuthFailed;

    await new Promise<void>((resolve, reject) => {
      (window as unknown as Record<string, () => void>)[CALLBACK_NAME] = () =>
        resolve();

      const params = new URLSearchParams({
        key: config.browserKey as string,
        libraries: "places,marker",
        // Google 권장 로딩 방식. 빼면 콘솔에 성능 경고가 뜬다.
        loading: "async",
        v: "weekly",
        language: "ko",
        region: "KR",
        callback: CALLBACK_NAME,
      });

      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
      script.async = true;
      script.onerror = () =>
        reject(new Error("Google Maps JS API 스크립트 로드에 실패했습니다."));
      document.head.appendChild(script);
    });

    return config;
  })();

  // 실패한 약속을 캐시해두면 키를 고쳐도 영영 실패한다 → 실패 시 캐시를 비운다.
  loadPromise.catch(() => {
    loadPromise = null;
  });

  return loadPromise;
}
