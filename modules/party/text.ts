// [여행루트] 사람이 입력한 짧은 글의 정리 — 닉네임·초대링크 메모가 공유한다. (V5-b)
//
// 왜 모듈로 떼어냈나:
//   원래 identity.ts 안의 비공개 함수였다. V5-b 에서 초대 링크 **메모**(label)도
//   같은 정리가 필요해졌는데, 복사해 두면 언젠가 한쪽만 고쳐진다 —
//   그러면 "닉네임엔 안 들어가는 글자가 메모로는 들어가는" 구멍이 생긴다.
//
// 순수함수만 둔다. 의존성 0 — 클라이언트 컴포넌트도 import 한다(§6-7).

/**
 * 보이지 않는 문자인가 — 제어문자·zero-width·방향제어(bidi)·서식문자.
 *
 * 정규식 리터럴 대신 코드포인트 비교로 쓴 이유: 이 범위를 정규식 안에 적으면
 *   **소스 파일 자체에 제어문자가 박힌다** — 에디터·diff·코드리뷰에서 보이지 않는 글자가 되고,
 *   범위마다 "이건 뭐다"라는 주석을 달 수도 없다.
 *
 * 지우는 이유: 줄바꿈이나 RTL 제어문자를 이름에 심으면 **다른 사람 화면**의
 *   레이아웃이 깨지거나 글자 순서가 뒤집힌다. 내 이름이 남의 화면을 망칠 수 있다.
 */
function isInvisible(cp: number): boolean {
  return (
    cp <= 0x1f || // C0 제어문자 (줄바꿈·탭 포함)
    (cp >= 0x7f && cp <= 0x9f) || // DEL + C1 제어문자
    (cp >= 0x200b && cp <= 0x200f) || // zero-width, 방향 표시
    (cp >= 0x202a && cp <= 0x202e) || // bidi 삽입·덮어쓰기
    (cp >= 0x2060 && cp <= 0x206f) || // word joiner, 서식 문자
    cp === 0xfeff // BOM
  );
}

/** 보이지 않는 문자를 걷어낸다. 서로게이트 쌍(이모지)이 쪼개지지 않게 코드포인트 단위로 센다. */
function stripInvisible(raw: string): string {
  return Array.from(raw)
    .filter((ch) => !isInvisible(ch.codePointAt(0) as number))
    .join("");
}

/**
 * 길이 제한 **전까지**의 정리 — 정리와 길이비교가 같은 기준을 쓰도록 한 군데에 모은다.
 *
 * 순서가 중요하다:
 *   ① 모든 공백류(줄바꿈·탭 포함)를 **먼저 보통 공백으로 바꾼다**.
 *      그냥 지우면 "민\n영"이 "민영"으로 붙어 입력한 사람의 의도와 달라진다.
 *   ② 그 다음 보이지 않는 문자를 지운다 — 여기 남은 건 공백이 아닌 것들뿐이다.
 *   ③ 마지막에 연속 공백을 1칸으로 줄이고 앞뒤를 자른다.
 */
export function cleanText(raw: string): string {
  return stripInvisible(raw.replace(/\s/g, " "))
    .replace(/ +/g, " ")
    .trim();
}

/** 정리한 뒤 코드포인트 단위로 자른다. 자르기 전 길이를 알고 싶으면 cleanText 를 직접 쓸 것. */
export function clampText(raw: string, max: number): string {
  return Array.from(cleanText(raw)).slice(0, max).join("");
}

/** 정리 후 길이(코드포인트). 길이 초과를 안내할지 판단할 때 쓴다. */
export function cleanLength(raw: string): number {
  return Array.from(cleanText(raw)).length;
}
