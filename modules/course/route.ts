// [코스구성] 동선 거리/순서 계산 (Haversine 기본). (Step 5)
//
// ⚠️ 구현은 modules/geo/distance.ts 로 옮겼다(v1·v2 공용).
//    기존 import 경로(@/modules/course/route)를 깨지 않도록 여기서 re-export 한다.
//    v1 코스 경로를 제거할 때 이 파일도 함께 지우고, import 를 @/modules/geo/distance 로 바꾼다.
export { haversineM, estimateWalkMinutes } from "@/modules/geo/distance";
