// [동행] 일행마다 다른 구르미 — 모양 × 색. 순수함수(단위 테스트 대상). (2026-11-13)
//
// 오너: "초대 인원별로 구르미를 다 다르게 선택할 수 있게, 색도 다르게".
//   · 모양 4 × 색 8. 저장은 "모양:색" 문자열 하나(예: "cat:mint") — DB trip_members.gurumi_style.
//   · 고르지 않은 사람은 **들어온 순서**로 기본값을 준다 — 처음부터 다 달라 보이게.
//   · 클라이언트도 쓰는 파일이다(그림 조립) → 서버 전용 의존성 금지.

export interface GurumiColor {
  id: string;
  name: string;
  /** 젤리 그라데이션: 위 · 가운데 · 아래. */
  stops: readonly [string, string, string];
}

export interface GurumiShape {
  id: string;
  name: string;
}

export const GURUMI_COLORS: readonly GurumiColor[] = [
  { id: "grape", name: "포도", stops: ["#C7A3F2", "#B583EC", "#9150D6"] },
  { id: "mint", name: "민트", stops: ["#A8EBDD", "#7FD9C6", "#3FB59B"] },
  { id: "peach", name: "복숭아", stops: ["#FFD3BF", "#FFB89A", "#F08A63"] },
  { id: "sky", name: "하늘", stops: ["#B9DCFF", "#93C5FD", "#5A9BEA"] },
  { id: "lemon", name: "레몬", stops: ["#FFF1A8", "#FBE27A", "#E7BE2F"] },
  { id: "berry", name: "딸기", stops: ["#FFC2D6", "#FF9EBB", "#E5628D"] },
  { id: "lime", name: "라임", stops: ["#D6F5A8", "#B9E77A", "#86C23B"] },
  { id: "cocoa", name: "코코아", stops: ["#D9B79C", "#C49A7A", "#956A4C"] },
];

export const GURUMI_SHAPES: readonly GurumiShape[] = [
  { id: "jelly", name: "말랑 젤리" },
  { id: "drop", name: "물방울" },
  { id: "cat", name: "고양이" },
  { id: "mochi", name: "찹쌀떡" },
];

export interface GurumiStyle {
  shape: string;
  color: string;
}

/** 원래 구르미(표지·지도·고르기 전). */
export const DEFAULT_GURUMI: GurumiStyle = { shape: "jelly", color: "grape" };

export function colorById(id: string): GurumiColor {
  return GURUMI_COLORS.find((c) => c.id === id) ?? GURUMI_COLORS[0];
}

/** "모양:색" → 스타일. 모르는 값이면 null(저장된 값을 믿지 않는다). */
export function parseGurumiStyle(value: unknown): GurumiStyle | null {
  if (typeof value !== "string") return null;
  const [shape, color, extra] = value.split(":");
  if (extra !== undefined) return null;
  if (!GURUMI_SHAPES.some((s) => s.id === shape) || !GURUMI_COLORS.some((c) => c.id === color)) return null;
  return { shape, color };
}

export function formatGurumiStyle(style: GurumiStyle): string {
  return `${style.shape}:${style.color}`;
}

/**
 * 고르지 않은 사람의 기본값 — 들어온 순서(index)로. 앞의 8명은 색이 모두 다르고 모양도 섞인다.
 * 색은 3칸씩 건너뛴다(8과 서로소) — 이웃한 사람이 비슷한 색(포도·딸기)이 되지 않게.
 */
export function defaultGurumiFor(index: number): GurumiStyle {
  const i = Math.max(0, Math.floor(index));
  return {
    shape: GURUMI_SHAPES[i % GURUMI_SHAPES.length].id,
    color: GURUMI_COLORS[(i * 3) % GURUMI_COLORS.length].id,
  };
}

/** 일행 한 명의 구르미 — 고른 게 있으면 그것, 없으면 순서 기본값. */
export function gurumiOf(saved: string | null | undefined, index: number): GurumiStyle {
  return parseGurumiStyle(saved) ?? defaultGurumiFor(index);
}
