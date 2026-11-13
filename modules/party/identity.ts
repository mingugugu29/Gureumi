// [여행루트] 사람 식별 — 게스트 ID · 닉네임 · 투표키. (V5)
// 순수함수 — 단위 테스트 대상. 서버 전용 모듈(node:fs 등) 금지(§6-7).
//
// 기획서 §7-1의 두 전제를 코드로 굳힌다:
//   ① 게스트 ID는 **서버가 발급한 랜덤값**이다. 클라이언트가 보내온 ID를 그대로 믿으면
//      아무나 남의 ID를 적어 넣어 사칭할 수 있다.
//   ② 닉네임은 **표시용일 뿐 권한 근거가 아니다**. "주최자"라고 적어도 권한은 안 생긴다.
import type { ActorRef } from "@/types";
// 글자 정리는 text.ts 한 곳에서만 한다 — 초대링크 메모(V5-b)도 같은 규칙을 쓴다.
import { cleanText } from "./text";

/** 게스트 ID 랜덤 길이(바이트). 128bit — 추측으로 맞힐 수 없는 수준. */
export const GUEST_ID_BYTES = 16;

/** 게스트 ID 접두어. 로그에서 사람 눈으로 구분하기 위한 표시이기도 하다. */
const GUEST_PREFIX = "g_";

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * 바이트 → 게스트 ID. 랜덤 생성과 포맷을 분리해 둬서 테스트가 고정값을 넣을 수 있다.
 * (fetchWithTimeout 이 fetch 를 주입받는 것과 같은 이유)
 */
export function guestIdFromBytes(bytes: Uint8Array): string {
  if (bytes.length < GUEST_ID_BYTES) {
    throw new Error(
      `게스트 ID 재료가 부족합니다(${bytes.length}바이트, ${GUEST_ID_BYTES} 필요).`,
    );
  }
  return GUEST_PREFIX + toHex(bytes.subarray(0, GUEST_ID_BYTES));
}

/** 암호학적 난수. Web Crypto 는 브라우저·Node 18+ 양쪽에 있으므로 분기하지 않는다. */
function cryptoRandomBytes(n: number): Uint8Array {
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/** 새 게스트 ID 발급. **서버에서만 호출할 것** (①번 전제). */
export function createGuestId(
  randomBytes: (n: number) => Uint8Array = cryptoRandomBytes,
): string {
  return guestIdFromBytes(randomBytes(GUEST_ID_BYTES));
}

/** 우리가 발급한 모양의 게스트 ID인가 — 쿠키/요청값을 믿기 전에 거른다. */
export function isGuestId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length === GUEST_PREFIX.length + GUEST_ID_BYTES * 2 &&
    value.startsWith(GUEST_PREFIX) &&
    /^[0-9a-f]+$/.test(value.slice(GUEST_PREFIX.length))
  );
}

// ──────────────────────────────────────────────────────────────
// 공개 ID — 쿠키(비밀)와 화면·DB 에 쓰는 이름(공개)을 나눈다 (2026-11-13, Codex 검증)
// ──────────────────────────────────────────────────────────────
//
// 왜 나누나
//   쿠키 값(`g_…`)은 **열쇠**다. 그 값을 그대로 일행 목록·투표자·담은 사람에 실어 보내면,
//   일행 누구나 주최자의 값을 보고 자기 쿠키에 넣어 주최자가 될 수 있다.
//   그래서 서버는 쿠키를 받으면 **한 방향 해시**로 공개 ID(`p_…`)를 만들어 그것만 쓴다.
//   DB 의 owner_guest_id · guest_id · voter_key · 담은 사람 모두 공개 ID 다.
//   공개 ID 를 알아도 쿠키는 거꾸로 만들 수 없고, 쿠키 자리에 넣으면 모양 검사(isGuestId)에서 떨어진다.

const PUBLIC_PREFIX = "p_";
/** 해시 앞에 붙이는 용도 표시 — 같은 값을 다른 데 해시해도 결과가 겹치지 않게. */
const PUBLIC_ID_DOMAIN = "gurumi:guest-public:v1:";

/** 쿠키의 게스트 ID(비밀) → 공개 ID. sha256 앞 16바이트를 hex 로. */
export async function publicGuestId(secret: string): Promise<string> {
  const data = new TextEncoder().encode(PUBLIC_ID_DOMAIN + secret);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", data));
  return PUBLIC_PREFIX + toHex(digest.subarray(0, GUEST_ID_BYTES));
}

// ──────────────────────────────────────────────────────────────
// 투표키 — DB stop_votes.voter_key 직렬화
// ──────────────────────────────────────────────────────────────
// 로그인 사용자와 게스트를 한 칼럼에 담는다. 두 칼럼으로 나누면
//   "한 사람이 한 번만"을 unique 제약 하나로 걸 수 없다(NULL 비교 문제, 0004 주석).

/** ActorRef → `u:<id>` | `g:<id>`. */
export function toVoterKey(actor: ActorRef): string {
  return actor.kind === "user" ? `u:${actor.id}` : `g:${actor.id}`;
}

/** `u:<id>` | `g:<id>` → ActorRef. 모양이 틀리면 null(믿지 않는다). */
export function parseVoterKey(key: string): ActorRef | null {
  const id = key.slice(2);
  if (!id) return null;
  if (key.startsWith("u:")) return { kind: "user", id };
  if (key.startsWith("g:")) return { kind: "guest", id };
  return null;
}

/** 같은 사람인가 — "내가 담은 장소", "내 투표" 판정에 쓴다. */
export function sameActor(a: ActorRef | null, b: ActorRef | null): boolean {
  if (!a || !b) return false;
  return a.kind === b.kind && a.id === b.id;
}

// ──────────────────────────────────────────────────────────────
// 닉네임 — 표시용 (②번 전제)
// ──────────────────────────────────────────────────────────────

/** 닉네임 길이 상한. 카드 한 줄에 들어가고 지도 라벨도 안 깨지는 선. */
export const NICKNAME_MAX = 12;

/** 닉네임이 비었을 때 쓰는 이름. 참여 자체를 막지는 않는다. */
export const NICKNAME_FALLBACK = "익명";

/** 닉네임 정리 — 공백 정돈, 보이지 않는 문자 제거, 길이 자르기. */
export function normalizeNickname(raw: string): string {
  return Array.from(cleanText(raw)).slice(0, NICKNAME_MAX).join("");
}

export interface NicknameCheck {
  /** 저장·표시에 쓸 이름. 비어 있던 경우 NICKNAME_FALLBACK 이 들어간다. */
  value: string;
  /** 입력 그대로 쓸 수 없었던 이유(길이 초과·전부 공백 등). 안내 문구로 쓴다. */
  problem: string | null;
}

/**
 * 입력 닉네임을 쓸 수 있는 형태로 만든다.
 *
 * 설계 결정: **실패시키지 않고 항상 쓸 값을 돌려준다.** 게스트 참여의 유일한 입력란에서
 *   "이 이름은 안 됩니다"로 막으면, 일행은 여행을 보러 온 것뿐인데 문 앞에서 돌아선다.
 *   대신 무엇을 고쳤는지 problem 으로 알려준다.
 */
export function checkNickname(raw: string): NicknameCheck {
  const value = normalizeNickname(raw);
  if (!value) {
    return {
      value: NICKNAME_FALLBACK,
      problem: "이름을 입력하면 일행이 알아보기 쉬워요",
    };
  }
  // 길이 때문에 잘렸는지 — 공백·보이지 않는 문자를 정리한 뒤 비교해야 정확하다
  if (Array.from(cleanText(raw)).length > NICKNAME_MAX) {
    return { value, problem: `${NICKNAME_MAX}자까지만 쓸 수 있어 줄였어요` };
  }
  return { value, problem: null };
}
