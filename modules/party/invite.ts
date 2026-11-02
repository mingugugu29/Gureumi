// [여행루트] 초대 링크 — 토큰 발급·해시·상태 판정. (V5-b)
//
// 순수함수만 둔다. 저장은 inviteStore.ts(서버 전용), 화면은 InviteSheet.tsx 가 맡는다.
// 서버 전용 모듈(node:fs 등) 금지 — 클라이언트도 상태·문구 판정에 이 파일을 쓴다(체크포인트 §6-7).
//
// 🔒 기획서 §7-1의 전제를 코드로 굳힌다:
//   ① 토큰 원문은 **발급 순간 한 번만** 오너에게 보이고, 저장되는 건 해시뿐이다.
//      DB가 유출돼도 링크를 복원할 수 없다.
//   ② 폐기는 행을 **지우지 않고** revoked_at 을 찍는다 — 누가 언제 끊었는지가 남아야 한다.
//   ③ 초대 링크로는 owner 를 줄 수 없다 (permissions.ts 의 INVITABLE_ROLES).
import type { TripInvite } from "@/types";
import { clampText, cleanLength } from "./text";

// ──────────────────────────────────────────────────────────────
// 토큰
// ──────────────────────────────────────────────────────────────

/**
 * 토큰 난수 길이(바이트). 128bit — 게스트 ID와 같은 기준이다.
 *
 * 왜 128bit 인가: 이 토큰 하나가 곧 여행 접근 권한이다. 짧게 줄여서 얻는 건
 *   주소가 조금 예뻐지는 것뿐이고, 잃는 건 "찍어서 남의 여행에 들어갈 수 없다"는 보장이다.
 */
export const INVITE_TOKEN_BYTES = 16;

/** base64url 글자판. 패딩(`=`)이 없어 주소에 그대로 실을 수 있다. */
const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** 16바이트 → 22글자. ceil(16*8/6) = 22. */
export const INVITE_TOKEN_LENGTH = 22;

/**
 * 바이트 → 토큰 문자열(base64url).
 *
 * `btoa`/`Buffer` 를 안 쓰는 이유: 전자는 Node 에서 deprecated 경고가 나고
 *   후자는 브라우저 번들에 polyfill 을 끌어온다. 22글자 만드는 데 둘 다 과하다.
 *   난수 생성과 포맷을 분리해 둔 것은 테스트가 고정 바이트를 넣을 수 있게 하려는 것이다
 *   (identity.ts 의 guestIdFromBytes 와 같은 이유).
 */
export function inviteTokenFromBytes(bytes: Uint8Array): string {
  if (bytes.length < INVITE_TOKEN_BYTES) {
    throw new Error(
      `초대 토큰 재료가 부족합니다(${bytes.length}바이트, ${INVITE_TOKEN_BYTES} 필요).`,
    );
  }
  const src = bytes.subarray(0, INVITE_TOKEN_BYTES);
  let out = "";
  // 3바이트(24bit)씩 4글자로. 마지막 1바이트는 남는 비트를 0으로 채워 2글자가 된다.
  for (let i = 0; i < src.length; i += 3) {
    const b0 = src[i];
    const b1 = src[i + 1];
    const b2 = src[i + 2];
    out += B64URL[b0 >> 2];
    out += B64URL[((b0 & 0b11) << 4) | ((b1 ?? 0) >> 4)];
    if (b1 === undefined) break;
    out += B64URL[((b1 & 0b1111) << 2) | ((b2 ?? 0) >> 6)];
    if (b2 === undefined) break;
    out += B64URL[b2 & 0b111111];
  }
  return out;
}

/** 암호학적 난수. Web Crypto 는 브라우저·Node 18+ 양쪽에 있으므로 분기하지 않는다. */
function cryptoRandomBytes(n: number): Uint8Array {
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/** 새 초대 토큰 발급. **서버에서만 호출할 것** — 원문은 응답 1회에만 실린다. */
export function createInviteToken(
  randomBytes: (n: number) => Uint8Array = cryptoRandomBytes,
): string {
  return inviteTokenFromBytes(randomBytes(INVITE_TOKEN_BYTES));
}

/**
 * 우리가 발급한 모양의 토큰인가 — 해시해서 DB를 뒤지기 **전에** 거른다.
 *
 * 먼저 거르는 이유: 아무 문자열이나 해시하면 길이·글자 검사 없이 DB 조회가 한 번 돈다.
 *   주소창에 장난으로 넣은 값으로 조회를 유발할 수 있다.
 */
export function isInviteToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length === INVITE_TOKEN_LENGTH &&
    /^[A-Za-z0-9_-]+$/.test(value)
  );
}

/**
 * 토큰 → 저장용 해시(sha256, 소문자 hex).
 *
 * 비동기인 이유: Web Crypto 의 digest 가 Promise 다. node:crypto 를 쓰면 동기로 쓸 수 있지만
 *   그러면 이 파일이 서버 전용이 되어 클라이언트가 상태 판정 함수를 못 가져온다.
 *   해시는 어차피 서버에서만 부른다 — 비동기 한 번이 모듈 경계보다 싸다.
 *
 * ⚠️ 솔트를 쓰지 않는다: 토큰은 사람이 고른 비밀번호가 아니라 **128bit 랜덤**이라
 *   사전공격·레인보우 테이블이 성립하지 않는다. 대신 들어온 토큰을 같은 방식으로 해시해
 *   비교하므로 저장소에는 원문이 어디에도 남지 않는다.
 */
export async function hashInviteToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

// ──────────────────────────────────────────────────────────────
// 링크
// ──────────────────────────────────────────────────────────────

/** 초대 링크가 도착하는 경로. 바꿀 땐 여기만 고친다. */
export const JOIN_PATH = "/join";

/**
 * 토큰 → 공유할 전체 주소.
 *
 * origin 을 **인자로 받는** 이유: 서버에서는 요청 헤더, 브라우저에서는 location 에서 온다.
 *   모듈이 둘 중 하나를 직접 읽으면 반대쪽에서 못 쓰거나 엉뚱한 주소(localhost)를 박는다.
 */
export function inviteUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}${JOIN_PATH}/${token}`;
}

// ──────────────────────────────────────────────────────────────
// 메모(label)
// ──────────────────────────────────────────────────────────────

/** 메모 길이 상한. "카톡방용", "민영이네 가족" 정도가 들어가는 선. */
export const INVITE_LABEL_MAX = 20;

/**
 * 메모 정리. 비어 있으면 null — DB 의 label 이 nullable 인 것과 맞춘다.
 *
 * 닉네임(checkNickname)과 달리 **대체값을 넣지 않는다.** 메모는 오너가 자기 링크를
 *   구분하려고 적는 것이라, 안 적었으면 비어 있는 게 맞다. "익명" 같은 걸 끼워 넣으면
 *   목록에 뜻 없는 글자만 늘어난다.
 */
export function normalizeInviteLabel(raw: string): string | null {
  return clampText(raw, INVITE_LABEL_MAX) || null;
}

/** 메모가 잘렸는지 — 입력칸 아래 안내를 띄울지 판단한다. */
export function inviteLabelTooLong(raw: string): boolean {
  return cleanLength(raw) > INVITE_LABEL_MAX;
}

// ──────────────────────────────────────────────────────────────
// 만료
// ──────────────────────────────────────────────────────────────

/** 발급 화면에서 고를 수 있는 유효기간. null = 무기한. */
export const EXPIRY_PRESETS = [
  { days: 7, label: "7일" },
  { days: 30, label: "30일" },
  { days: null, label: "무기한" },
] as const;

export type ExpiryDays = (typeof EXPIRY_PRESETS)[number]["days"];

/** 고를 수 있는 유효기간인가 — 요청 body 를 믿기 전에 거른다. */
export function isExpiryDays(value: unknown): value is ExpiryDays {
  return EXPIRY_PRESETS.some((p) => p.days === value);
}

/**
 * 유효기간(일) → 만료 시각 ISO. 무기한이면 null.
 *
 * now 를 주입받는 이유: 테스트가 "29일 뒤엔 살아있고 31일 뒤엔 죽는다"를 시간을
 *   기다리지 않고 확인할 수 있어야 한다.
 */
export function expiresAtFrom(
  days: ExpiryDays,
  now: number = Date.now(),
): string | null {
  if (days == null) return null;
  return new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * 이 링크가 **원래 며칠짜리로** 발급됐는지 — 재발급이 같은 조건을 쓰려면 필요하다.
 *
 * 남은 기간을 쓰지 않는 이유: 재발급은 새 링크다. 30일짜리를 25일 뒤에 다시 끊었다고
 *   5일짜리를 주면 받는 사람에게 설명할 수 없다. 그래서 발급 당시의 폭을 복원한다.
 *
 * 프리셋에 없는 폭(손으로 넣은 값·DB 이전 데이터)은 가장 가까운 프리셋으로 맞춘다 —
 *   재발급이 실패하는 것보다 하루이틀 다른 게 낫다.
 */
export function originalExpiryDays(
  invite: Pick<TripInvite, "createdAt" | "expiresAt">,
): ExpiryDays {
  if (!invite.expiresAt) return null;
  const spanMs = Date.parse(invite.expiresAt) - Date.parse(invite.createdAt);
  const spanDays = spanMs / (24 * 60 * 60 * 1000);
  const candidates = EXPIRY_PRESETS.map((p) => p.days).filter(
    (d): d is Exclude<ExpiryDays, null> => d != null,
  );
  return candidates.reduce((best, d) =>
    Math.abs(d - spanDays) < Math.abs(best - spanDays) ? d : best,
  );
}

// ──────────────────────────────────────────────────────────────
// 상태
// ──────────────────────────────────────────────────────────────

/** 링크 하나의 지금 상태. */
export type InviteStatus = "active" | "revoked" | "expired";

/** 상태 표시용 이름. */
export const INVITE_STATUS_LABEL: Record<InviteStatus, string> = {
  active: "사용 중",
  revoked: "폐기됨",
  expired: "기간 지남",
};

/**
 * 링크가 지금 어떤 상태인가.
 *
 * 폐기를 만료보다 **먼저** 보는 이유: 둘 다 해당되면 사람이 한 행동(폐기)을 보여주는 게
 *   맞다. "기간 지남"으로 적으면 오너가 끊은 사실이 화면에서 사라진다.
 */
export function inviteStatus(
  invite: Pick<TripInvite, "revokedAt" | "expiresAt">,
  now: number = Date.now(),
): InviteStatus {
  if (invite.revokedAt) return "revoked";
  if (invite.expiresAt && Date.parse(invite.expiresAt) <= now) return "expired";
  return "active";
}

/** 이 링크로 지금 들어올 수 있는가 — 서버가 토큰을 받았을 때의 유일한 판정. */
export function isInviteUsable(
  invite: Pick<TripInvite, "revokedAt" | "expiresAt">,
  now: number = Date.now(),
): boolean {
  return inviteStatus(invite, now) === "active";
}

/**
 * 못 들어오는 이유 — 들어온 사람에게 보여줄 말. 쓸 수 있으면 null.
 *
 * 토큰이 아예 없는 경우와 폐기된 경우를 **구분해서** 말한다. 전자는 주소가 잘못 복사된 것이고
 *   후자는 오너가 끊은 것이다 — 받은 사람이 할 행동(다시 복사해 달라 / 다시 초대해 달라)이 다르다.
 */
export function joinDenialReason(status: InviteStatus | "unknown"): string | null {
  switch (status) {
    case "active":
      return null;
    case "revoked":
      return "주최자가 이 링크를 끊었어요. 새 링크를 받아야 들어올 수 있어요";
    case "expired":
      return "이 링크는 유효기간이 지났어요. 새 링크를 받아야 들어올 수 있어요";
    case "unknown":
      return "링크가 올바르지 않아요. 주소가 끝까지 복사됐는지 확인해 주세요";
  }
}
