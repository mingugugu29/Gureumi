// 외부(Google) fetch 호출 타임아웃 래퍼.
// 응답이 지연되면 서버리스 함수가 매달려(요청 슬롯/비용 낭비) 다른 요청까지 지연되는 것을 방지.
// AbortSignal.timeout 으로 상한을 걸고, 타임아웃 에러는 사람이 읽을 메시지로 정규화한다.

/** Google Places 계열 외부 호출 기본 타임아웃(ms). */
export const GOOGLE_FETCH_TIMEOUT_MS = 8_000;

/**
 * 타임아웃이 적용된 fetch. init.signal 로 AbortSignal.timeout 을 주입한다.
 * 시간 초과 시 DOMException("TimeoutError") → 명확한 Error 로 변환해 던진다.
 * @param f       fetch 구현(테스트 주입 가능). 기본 전역 fetch.
 * @param input   요청 URL.
 * @param init    RequestInit(여기에 signal 을 덮어씌운다).
 * @param ms      타임아웃(ms). 기본 GOOGLE_FETCH_TIMEOUT_MS.
 * @param label   에러 메시지에 쓸 호출 이름(예: "Nearby Search").
 */
export async function fetchWithTimeout(
  f: typeof fetch,
  input: string,
  init: RequestInit,
  ms: number = GOOGLE_FETCH_TIMEOUT_MS,
  label = "외부 API",
): Promise<Response> {
  try {
    return await f(input, { ...init, signal: AbortSignal.timeout(ms) });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new Error(`${label} 응답 시간 초과(${ms}ms)`);
    }
    throw err;
  }
}
