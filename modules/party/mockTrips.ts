// [여행루트] 목업으로 도는 여행 — 샘플(전주)과 새 여행 초안. 저장한 여행(uuid)은 여기 없다.
// tripAccess 와 partyRepo 가 서로를 import 하지 않도록 따로 뺐다.
import { mockTrip } from "@/modules/trip/mock";

/** 목업 여행의 제목 — 초대받은 사람에게 "무슨 여행에 초대됐는지" 보여주려면 필요하다. */
export const MOCK_TRIP_TITLES: Record<string, string> = {
  [mockTrip().id]: mockTrip().title,
  trip_draft: "새 여행",
};
