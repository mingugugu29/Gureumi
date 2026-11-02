// [날씨] 위경도 → 기상청 격자(nx, ny). (W1)
// 순수함수 — 단위 테스트 대상.
//
// 기상청 단기예보 API는 위경도가 아니라 5km 격자 번호(nx, ny)를 받는다.
// 변환식은 기상청이 배포하는 "동네예보 격자 변환" 공식(Lambert Conformal Conic)을 그대로 옮긴 것.

const RE = 6371.00877; // 지구 반경(km)
const GRID = 5.0; // 격자 간격(km)
const SLAT1 = 30.0; // 표준 위도 1
const SLAT2 = 60.0; // 표준 위도 2
const OLON = 126.0; // 기준점 경도
const OLAT = 38.0; // 기준점 위도
const XO = 43; // 기준점 X좌표
const YO = 136; // 기준점 Y좌표

const DEGRAD = Math.PI / 180.0;

// 투영 상수 — 모듈 로드 시 1회 계산
const re = RE / GRID;
const slat1 = SLAT1 * DEGRAD;
const slat2 = SLAT2 * DEGRAD;
const olon = OLON * DEGRAD;
const olat = OLAT * DEGRAD;

const sn =
  Math.log(Math.cos(slat1) / Math.cos(slat2)) /
  Math.log(
    Math.tan(Math.PI * 0.25 + slat2 * 0.5) /
      Math.tan(Math.PI * 0.25 + slat1 * 0.5),
  );
const sf =
  (Math.pow(Math.tan(Math.PI * 0.25 + slat1 * 0.5), sn) * Math.cos(slat1)) / sn;
const ro = (re * sf) / Math.pow(Math.tan(Math.PI * 0.25 + olat * 0.5), sn);

export interface KmaGrid {
  nx: number;
  ny: number;
}

/**
 * 위경도 → 기상청 격자.
 * 한국 밖 좌표를 넣으면 범위를 벗어난 격자가 나오고, API는 자료 없음으로 응답한다.
 */
export function toKmaGrid(lat: number, lng: number): KmaGrid {
  const ra =
    (re * sf) / Math.pow(Math.tan(Math.PI * 0.25 + lat * DEGRAD * 0.5), sn);

  let theta = lng * DEGRAD - olon;
  if (theta > Math.PI) theta -= 2.0 * Math.PI;
  if (theta < -Math.PI) theta += 2.0 * Math.PI;
  theta *= sn;

  return {
    nx: Math.floor(ra * Math.sin(theta) + XO + 0.5),
    ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5),
  };
}

/** 격자가 기상청 동네예보 범위(대략 한반도) 안인지. 밖이면 호출해도 자료가 없다. */
export function isInKoreaGrid({ nx, ny }: KmaGrid): boolean {
  return nx >= 1 && nx <= 149 && ny >= 1 && ny <= 253;
}
