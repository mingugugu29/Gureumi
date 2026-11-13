// [여행루트] 게스트 신원을 담는 쿠키 — 발급·읽기·지우기. (V5-c)
//
// ⚠️ 서버 전용. 클라이언트 컴포넌트에서 import 하면 안 된다(§6-7).
//    next/headers 와 next/server 를 쓰기 때문에 브라우저 번들에 들어가면 빌드가 깨진다.
//
// 왜 쿠키인가 (기획서 §7-1 ①번 전제)
//   게스트 ID 는 **서버가 발급한 랜덤값**이어야 한다. 브라우저가 보내온 ID 를 그대로
//   믿으면 아무나 남의 ID 를 적어 넣어 사칭한다. 그래서 localStorage 가 아니라 쿠키다 —
//   httpOnly 로 두면 스크립트가 값을 읽지도 고치지도 못하고, 요청마다 서버가 받는다.
//
// 왜 "여행별"이 아니라 쿠키 하나인가
//   쿠키는 사람 하나를 가리키고, "그 사람이 이 여행에서 무슨 권한인가"는 trip_members 가
//   답한다. 여행마다 쿠키를 따로 두면 여행이 늘어날 때마다 쿠키가 늘고,
//   같은 사람이 여행마다 다른 사람이 되어 "내가 담은 곳"을 이어 볼 수 없다.
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { createGuestId, isGuestId, publicGuestId } from "./identity";

/** 쿠키 이름. 바꿀 땐 여기만 고친다 — 바꾸면 기존 게스트가 전원 로그아웃된다. */
export const GUEST_COOKIE = "trip_guest";

/**
 * 쿠키 수명(초). 180일.
 *
 * 세션 쿠키로 두지 않는 이유: 창을 닫으면 신원이 사라져서, 다음에 들어올 때
 *   "내가 담은 곳"과 내 투표가 전부 남의 것이 된다. 여행은 몇 주에 걸쳐 짜는 일이다.
 */
const MAX_AGE_SEC = 180 * 24 * 60 * 60;

/**
 * 쿠키 옵션. 한 군데서만 만든다 — 발급과 삭제가 다른 옵션을 쓰면 **삭제가 안 된다**
 *   (브라우저는 name·path·domain 이 같을 때만 같은 쿠키로 본다).
 *
 * · httpOnly: 스크립트가 신원을 읽거나 바꿀 수 없다(위 ①번 전제).
 * · sameSite lax: 초대 링크는 **카톡·메일에서 눌러서** 들어온다. strict 로 두면
 *     그렇게 들어온 첫 요청에 쿠키가 실리지 않아 매번 새 사람이 된다.
 * · secure: 운영에서만. dev 는 http://localhost 라 secure 를 걸면 쿠키가 아예 안 심긴다.
 */
function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

/**
 * 지금 요청의 게스트 ID. 없거나 **모양이 틀리면 null**.
 *
 * 모양을 검사하는 이유: 쿠키는 사람이 직접 고칠 수 있는 값이다(httpOnly 는 스크립트만
 *   막는다 — 개발자도구나 다른 클라이언트로는 아무 값이나 보낼 수 있다).
 *   우리가 발급한 모양이 아니면 신원이 없는 것으로 본다.
 */
export async function readGuestSecret(): Promise<string | null> {
  const value = (await cookies()).get(GUEST_COOKIE)?.value;
  return isGuestId(value) ? value : null;
}

/**
 * 지금 요청한 사람의 **공개 ID**(identity.ts 의 publicGuestId). 쿠키가 없거나 모양이 틀리면 null.
 *
 * 권한 판정·DB 저장·화면 표시는 모두 이 값을 쓴다. 쿠키 값(비밀)은 이 파일 밖으로 나가지 않는다
 *   — 응답 쿠키로 다시 심을 때만 ensureGuest 가 들고 있다.
 */
export async function readGuestId(): Promise<string | null> {
  const secret = await readGuestSecret();
  return secret ? publicGuestId(secret) : null;
}

/**
 * 신원이 없으면 새로 만든다. `fresh` 가 true 면 부르는 쪽이 응답에 setGuestCookie(res, secret) 를 해야 한다.
 * 이미 쿠키가 있어도 같은 값을 다시 심어도 된다(수명 연장).
 */
export async function ensureGuest(): Promise<{ secret: string; id: string; fresh: boolean }> {
  const existing = await readGuestSecret();
  const secret = existing ?? createGuestId();
  return { secret, id: await publicGuestId(secret), fresh: !existing };
}

/**
 * 응답에 게스트 쿠키를 심는다.
 *
 * `cookies().set()` 이 아니라 **응답 객체**에 심는 이유: 라우트 핸들러에서 쿠키 저장소를
 *   직접 쓰는 건 Next 버전에 따라 동작이 갈린다. 응답에 붙이는 쪽은 어디서나 같고,
 *   "이 응답과 함께 신원이 나간다"가 코드에 그대로 보인다.
 */
export function setGuestCookie<T>(
  res: NextResponse<T>,
  secret: string,
): NextResponse<T> {
  res.cookies.set(GUEST_COOKIE, secret, {
    ...cookieOptions(),
    maxAge: MAX_AGE_SEC,
  });
  return res;
}

/**
 * 게스트 쿠키를 지운다 — 여행에서 나갈 때.
 *
 * maxAge 0 으로 **덮어쓴다**(delete 가 아니라). 옵션이 발급 때와 같아야 지워지므로
 *   같은 cookieOptions() 를 통과시키는 이 방식이 안전하다.
 */
export function clearGuestCookie<T>(res: NextResponse<T>): NextResponse<T> {
  res.cookies.set(GUEST_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
  return res;
}
