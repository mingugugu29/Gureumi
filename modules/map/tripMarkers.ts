// [여행루트] 여행 전용 마커 — 숙소 아이콘 + Day별 색 번호핀 + 내 위치(구르미). (V3-c / V6-d)
// v1(markers.ts)은 카테고리 기준이라 그대로 두고, 여행용은 여기서 따로 만든다.
import { slimeSvgMarkup } from "@/modules/companion/slime";

/**
 * Day별 구분 색. "전체 보기"에서 어느 날 동선인지 색으로 구분한다.
 * 색각 이상도 구분되도록 색상환에서 충분히 떨어진 색을 쓰고, 핀의 숫자로 한 번 더 구분된다.
 *
 * 🆕 2026-11-02 꿈결 팔레트에 맞춰 **채도를 낮추고 파스텔 쪽으로** 옮겼다.
 *   ⚠️ 색상(hue)은 그대로 벌려 뒀다 — 전부 보라 계열로 바꾸면 예뻐지는 대신
 *      "어느 날 동선인지"를 색으로 구분하는 기능이 죽는다. 그건 장식이 기능을 지우는 것이다.
 *      Day1 만 브랜드 보라로 맞췄다(가장 자주 보는 날이라 앱 색과 같으면 덜 튄다).
 */
export const DAY_COLORS = [
  { base: "#A86BE8", dark: "#7A3CBB", name: "보라" },
  { base: "#F2A65A", dark: "#C4701C", name: "살구" },
  { base: "#5FD3BE", dark: "#1F9480", name: "민트" },
  { base: "#EF85B4", dark: "#C04A80", name: "핑크" },
  { base: "#6FB7EE", dark: "#2F7FBE", name: "하늘" },
  { base: "#A8C462", dark: "#6B8A24", name: "연두" },
] as const;

export function dayColor(dayIndex: number) {
  return DAY_COLORS[(dayIndex - 1) % DAY_COLORS.length];
}

/**
 * 숙소 마커 — 번호핀과 확실히 구분되도록 모양 자체를 다르게 만든다.
 * (번호핀 = 물방울형 PinElement / 숙소 = 집 아이콘 + "숙소" 라벨이 붙은 알약형)
 */
export function buildBaseContent(): HTMLElement {
  const wrap = document.createElement("div");
  wrap.style.cssText = [
    "display:flex",
    "align-items:center",
    "gap:5px",
    "padding:6px 10px 6px 7px",
    "border-radius:999px",
    "background:#4A3C63",
    "color:#FFFFFF",
    "font-family:Pretendard,system-ui,sans-serif",
    "font-size:12px",
    "font-weight:700",
    "letter-spacing:-0.01em",
    "white-space:nowrap",
    "box-shadow:0 2px 10px rgba(0,0,0,0.35)",
    "border:2px solid #FFFFFF",
    "transform:translateY(-2px)",
  ].join(";");

  const icon = document.createElement("span");
  icon.textContent = "🏠";
  icon.style.fontSize = "14px";
  icon.setAttribute("aria-hidden", "true");

  const label = document.createElement("span");
  label.textContent = "숙소";

  wrap.append(icon, label);
  return wrap;
}

/** Day 색을 입힌 번호 핀. */
export function buildNumberedPin(
  order: number,
  dayIndex: number,
  highlighted: boolean,
): HTMLElement {
  const color = dayColor(dayIndex);
  const pin = new google.maps.marker.PinElement({
    background: highlighted ? color.dark : color.base,
    borderColor: color.dark,
    glyphColor: "#FFFFFF",
    glyphText: String(order),
    scale: highlighted ? 1.4 : 1.1,
  });
  return pin.element;
}

/**
 * 내 위치 마커 — **구르미가 거기 서 있다.** (2026-11-04 오너 지시)
 *
 * 왜 파란 점이 아닌가
 *   지도 앱의 파란 점은 "장치의 위치"지만, 이 앱에서 내 위치는 *일정 위의 내 자리*다.
 *   같이 짜는 사람이 여럿인 화면에서 파란 점은 그냥 점이고, 캐릭터는 "나"로 읽힌다.
 *   캐릭터를 들여놨으면 가장 쓸모 있는 자리에 세우는 게 맞다.
 *
 * 정확도 원(accuracy circle)은 여기서 그리지 않는다 — 그건 Circle 오버레이라
 *   마커의 일이 아니다. 필요해지면 TripMap 이 지도에 직접 올린다.
 *
 * ⚠️ 별(star)은 끈다. 14px 짜리 마커에서는 별이 몸만큼 커 보여서 뭔지 알 수 없다.
 */
export function buildMeContent(): HTMLElement {
  const wrap = document.createElement("div");
  wrap.style.cssText = [
    "display:flex",
    "flex-direction:column",
    "align-items:center",
    "gap:2px",
    // 마커 기준점은 **발밑**이어야 한다 — 가운데로 두면 캐릭터가 위치보다 아래에 선다.
    "transform:translateY(-6px)",
    "pointer-events:none",
  ].join(";");

  const body = document.createElement("div");
  body.style.cssText = "width:38px;height:38px;filter:drop-shadow(0 2px 6px rgba(74,60,99,0.45))";
  body.innerHTML = slimeSvgMarkup({ mood: "travelling", star: false, uid: `marker${Math.random().toString(36).slice(2, 8)}` });
  const svg = body.querySelector("svg");
  if (svg) {
    svg.setAttribute("width", "38");
    svg.setAttribute("height", "38");
  }

  const label = document.createElement("span");
  label.textContent = "나";
  label.style.cssText = [
    "padding:1px 7px",
    "border-radius:999px",
    "background:#4A3C63",
    "color:#FFFFFF",
    "font-family:Pretendard,system-ui,sans-serif",
    "font-size:11px",
    "font-weight:700",
    "line-height:1.5",
    "white-space:nowrap",
    "box-shadow:0 1px 4px rgba(0,0,0,0.3)",
  ].join(";");

  wrap.append(body, label);
  return wrap;
}
