// [지도표시] 핀 메타 + AdvancedMarkerElement/PinElement 컨텐츠 빌더. (Step 2/5)
// PinElement/AdvancedMarkerElement 는 marker 라이브러리 로드 후(runtime)에만 호출할 것.
import type { LatLng, Category } from "@/types";

/** 카테고리별 핀 표시 정보(번호/색/라벨). */
export const CATEGORY_MARKER: Record<Category, { order: number; emoji: string; labelKo: string }> = {
  restaurant: { order: 1, emoji: "🍽️", labelKo: "맛집" },
  cafe: { order: 2, emoji: "☕", labelKo: "카페" },
  activity: { order: 3, emoji: "🎡", labelKo: "놀거리" },
  other: { order: 4, emoji: "📍", labelKo: "그 외" },
};

export const ANCHOR_MARKER = { emoji: "🏠", labelKo: "숙소" } as const;

/** 숙소(앵커) 핀 컨텐츠(잉크 블랙 PinElement). */
export function buildAnchorContent(): HTMLElement {
  const pin = new google.maps.marker.PinElement({
    background: "#4A3C63",
    borderColor: "#4A3C63",
    glyphColor: "#F7F1EA",
    glyphText: ANCHOR_MARKER.emoji,
  });
  return pin.element;
}

/** 코스 장소 핀 컨텐츠(번호 글리프, 하이라이트 시 강조). */
export function buildPlaceContent(order: number, highlighted: boolean): HTMLElement {
  const pin = new google.maps.marker.PinElement({
    background: highlighted ? "#9150D6" : "#A86BE8",
    borderColor: highlighted ? "#7A3CBB" : "#9150D6",
    glyphColor: "#FFFFFF",
    glyphText: String(order),
    scale: highlighted ? 1.4 : 1.1,
  });
  return pin.element;
}

/** AdvancedMarkerElement.position(LatLng|리터럴|고도) → 평면 LatLng. */
export function positionToLatLng(
  pos: google.maps.marker.AdvancedMarkerElement["position"],
): LatLng | null {
  if (!pos) return null;
  if (pos instanceof google.maps.LatLng) {
    return { lat: pos.lat(), lng: pos.lng() };
  }
  // LatLngLiteral / LatLngAltitude(Literal) 모두 lat/lng 숫자 속성을 가진다.
  const { lat, lng } = pos as google.maps.LatLngLiteral;
  if (typeof lat === "number" && typeof lng === "number") return { lat, lng };
  return null;
}
