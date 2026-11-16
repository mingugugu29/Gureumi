// [위치입력] 주소 → 좌표 (Places New: PlaceAutocompleteElement). (Step 2)
// 브라우저 Maps JS의 places 라이브러리를 사용(도메인제한 키). 서버 키는 노출하지 않음.
// 레거시 google.maps.places.Autocomplete 는 deprecated → 웹컴포넌트로 마이그레이션.
import type { LatLng } from "@/types";
import { loadGoogleMaps } from "@/modules/map/loader";

export interface PlaceSelection {
  location: LatLng;
  formattedAddress: string;
  /** 장소명(예: "전주 한옥마을"). 긴 주소 대신 제목·표시에 쓴다. */
  displayName?: string;
  placeId?: string;
  /** Google place types. 직접 검색으로 담을 때 우리 카테고리를 고르는 데 쓴다(V5-d). */
  types?: string[];
  /** Google 이 고른 대표 타입. types 배열보다 정확해 먼저 본다. */
  primaryType?: string;
}

/**
 * 컨테이너에 PlaceAutocompleteElement(웹컴포넌트)를 생성·부착한다.
 * 사용자가 후보를 선택하면 onSelect 콜백 호출. 정리(remove) 함수를 반환.
 *
 * 레거시 Autocomplete와 달리 자체 입력 UI를 가진 엘리먼트라, 기존 <input>이 아닌
 * 컨테이너에 append 한다.
 *
 * TODO(§12): 시작 도시 확정 후 locationBias/locationRestriction으로 검색 범위를 제한한다.
 */
export async function attachAutocomplete(
  container: HTMLElement,
  onSelect: (sel: PlaceSelection) => void,
): Promise<() => void> {
  await loadGoogleMaps();

  const element = new google.maps.places.PlaceAutocompleteElement({
    requestedLanguage: "ko",
    requestedRegion: "KR",
  });
  element.style.width = "100%";
  // 유리 디자인 — 모양은 styles/autocomplete.css 가 이 클래스로 입힌다(2026-11-16 오너: 검색칸이 검은 상자로 보였다)
  element.classList.add("glass-autocomplete");
  container.appendChild(element);

  const handler = async (
    ev: google.maps.places.PlacePredictionSelectEvent,
  ): Promise<void> => {
    const place = ev.placePrediction.toPlace();
    // displayName 은 formattedAddress/location 과 같은 기본(Essentials) 필드라 과금 등급이 올라가지 않는다.
    // 🆕 types·primaryType 도 같은 Essentials 묶음으로 보고 추가했다(V5-d, 직접 검색 분류용).
    //    ⚠️ 혹시 청구서에서 Place Details 등급이 올라간 게 보이면 **이 줄을 먼저 의심할 것.**
    //       빼도 앱은 돈다 — 분류가 전부 "그 외"가 될 뿐이다(placeFromSearch 의 기본값).
    await place.fetchFields({
      fields: [
        "location",
        "formattedAddress",
        "displayName",
        "id",
        "types",
        "primaryType",
      ],
    });
    const loc = place.location;
    if (!loc) return;
    onSelect({
      location: { lat: loc.lat(), lng: loc.lng() },
      formattedAddress: place.formattedAddress ?? "",
      displayName: place.displayName ?? undefined,
      placeId: place.id,
      types: place.types ?? undefined,
      primaryType: place.primaryType ?? undefined,
    });
  };

  element.addEventListener("gmp-select", handler);

  return () => {
    // removeEventListener 는 커스텀 이벤트맵 오버로드가 없어 표준 시그니처로 캐스팅.
    // (동일 함수 참조를 넘기므로 리스너는 정상 해제된다.)
    element.removeEventListener(
      "gmp-select",
      handler as unknown as EventListener,
    );
    element.remove();
  };
}
