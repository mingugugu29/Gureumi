// [여행루트] "내 여행에서 가져오기"를 체험해 볼 **예시 여행**. (2026-11-13, 오너: "예시 데이터")
//
// 저장소가 연결되지 않았거나 아직 저장한 여행이 없을 때, 샘플·초안 편집기에서만 보여준다.
//   저장한 여행(실DB)에서는 절대 섞지 않는다 — 진짜 내 여행 목록에 가짜가 끼면 안 된다.
// 장소 id 는 `sample_` 로 시작한다(Google place id 가 아니다 — 상세 정보 호출을 하지 않는다).
import type { ImportableDay } from "./importPlaces";

export interface SampleTrip {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  days: ImportableDay[];
}

export const SAMPLE_IMPORT_TRIPS: readonly SampleTrip[] = [
  {
    id: "sample_busan",
    title: "부산 2박3일",
    startDate: "2026-08-14",
    endDate: "2026-08-16",
    days: [
      {
        dayIndex: 1,
        date: "2026-08-14",
        places: [
          { placeId: "sample_busan_1", name: "해운대 해수욕장", category: "activity", lat: 35.1587, lng: 129.1604 },
          { placeId: "sample_busan_2", name: "해운대 암소갈비집", category: "restaurant", lat: 35.1631, lng: 129.1636 },
          { placeId: "sample_busan_3", name: "더베이 101", category: "cafe", lat: 35.1564, lng: 129.1521 },
        ],
      },
      {
        dayIndex: 2,
        date: "2026-08-15",
        places: [
          { placeId: "sample_busan_4", name: "감천문화마을", category: "activity", lat: 35.0975, lng: 129.0106 },
          { placeId: "sample_busan_5", name: "자갈치시장", category: "restaurant", lat: 35.0966, lng: 129.0306 },
          { placeId: "sample_busan_6", name: "흰여울문화마을", category: "activity", lat: 35.0781, lng: 129.0446 },
        ],
      },
      {
        dayIndex: 3,
        date: "2026-08-16",
        places: [
          { placeId: "sample_busan_7", name: "광안리 해변 카페거리", category: "cafe", lat: 35.1532, lng: 129.1186 },
          { placeId: "sample_busan_8", name: "돼지국밥 골목", category: "restaurant", lat: 35.1368, lng: 129.0594 },
        ],
      },
    ],
  },
  {
    id: "sample_gangneung",
    title: "강릉 당일치기",
    startDate: "2026-10-03",
    endDate: "2026-10-03",
    days: [
      {
        dayIndex: 1,
        date: "2026-10-03",
        places: [
          { placeId: "sample_gangneung_1", name: "안목해변 커피거리", category: "cafe", lat: 37.7722, lng: 128.9479 },
          { placeId: "sample_gangneung_2", name: "초당 순두부마을", category: "restaurant", lat: 37.7917, lng: 128.9145 },
          { placeId: "sample_gangneung_3", name: "경포대", category: "activity", lat: 37.7956, lng: 128.8962 },
          { placeId: "sample_gangneung_4", name: "중앙시장 닭강정", category: "restaurant", lat: 37.7545, lng: 128.8987 },
        ],
      },
    ],
  },
];
