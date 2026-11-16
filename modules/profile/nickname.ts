// [내 정보] 이 기기에 저장해 두는 내 닉네임. (2026-11-16)
// 로그인이 없어서(오너 결정: 닉네임만) 기기에 둔다. 초대 링크로 참여할 때·커뮤니티에 올릴 때 미리 채워 준다.
// 규칙(길이·정리)은 일행 참여와 같다 — modules/party/identity.ts 의 checkNickname.
import { normalizeNickname } from "@/modules/party/identity";

export const NICKNAME_KEY = "gurumi:nickname";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readNickname(storage: StorageLike): string {
  try {
    return normalizeNickname(storage.getItem(NICKNAME_KEY) ?? "");
  } catch {
    return "";
  }
}

/** 정리한 값을 저장하고 돌려준다. 비면 지운다. */
export function saveNickname(storage: StorageLike, raw: string): string {
  const value = normalizeNickname(raw);
  try {
    if (value) storage.setItem(NICKNAME_KEY, value);
    else storage.removeItem(NICKNAME_KEY);
  } catch {
    /* 저장이 막힌 브라우저 — 이번 화면에서만 쓴다 */
  }
  return value;
}
