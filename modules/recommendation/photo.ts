// [추천엔진] Place Photo (New) 미디어 헬퍼. (실사진 연동)
// 정책: photoName(=`places/{id}/photos/{ref}`)은 Google 콘텐츠 → 영구저장 금지(캐시/런타임만).
//       실제 이미지는 서버 프록시에서만 키를 사용해 가져온다(키 노출 방지).

/** Place Photo 미디어 resource name 형식. SSRF 방지를 위해 엄격히 검증한다. */
const PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;

/** photoName이 유효한 Place Photo 미디어 resource name인지 검증(순수 함수). */
export function isValidPhotoName(name: string): boolean {
  return PHOTO_NAME_RE.test(name);
}

/** 표시 너비를 안전 범위(1~1600px)로 정규화. 비용/품질 통제. */
export function clampPhotoWidth(
  width: number | undefined,
  fallback = 400,
): number {
  if (!Number.isFinite(width) || width === undefined) return fallback;
  return Math.min(1600, Math.max(1, Math.round(width)));
}

/**
 * 클라이언트 <img src>용 내부 프록시 경로(키 미포함).
 * PlaceCard 등 UI에서 사용한다.
 */
export function photoProxyPath(photoName: string, width = 400): string {
  const params = new URLSearchParams({
    name: photoName,
    w: String(clampPhotoWidth(width)),
  });
  return `/api/places/photo?${params.toString()}`;
}

/**
 * 서버 전용 Google Place Photo (New) media URL(키 포함).
 * 프록시 라우트에서만 호출한다(절대 클라이언트로 노출 금지).
 */
export function buildPhotoMediaUrl(
  photoName: string,
  apiKey: string,
  width = 400,
): string {
  const w = clampPhotoWidth(width);
  const params = new URLSearchParams({
    maxWidthPx: String(w),
    key: apiKey,
  });
  return `https://places.googleapis.com/v1/${photoName}/media?${params.toString()}`;
}
