// [여행루트] 초대 링크 저장소 — **목업(메모리)**. (V5-b)
//
// ⚠️ 서버 전용. 클라이언트 컴포넌트에서 import 하면 안 된다(체크포인트 §6-7과 같은 종류의 사고).
//
// 왜 메모리인가
//   Supabase 가 아직 없다(체크포인트 §2 ②). 그렇다고 발급·폐기 화면을 V4 뒤로 미루면
//   화면 작업이 오너의 외부 셋업에 인질로 잡힌다 — 날씨에서 한 번 겪은 그 문제다(§5).
//   그래서 **Supabase 가 할 일의 모양만 그대로** 메모리로 흉내 낸다.
//
// V4 에서 교체할 때 바뀌는 건 이 파일 안쪽뿐이다. 함수 네 개의 뜻이 0004 스키마와 1:1이다:
//   insertInvite  → insert into trip_invites (token_hash, role, label, expires_at)
//   listInvites   → select * from trip_invites where trip_id = $1 order by created_at desc
//   findByHash    → select * from trip_invites where token_hash = $1
//   revokeInvite  → update trip_invites set revoked_at = now() where id = $1 and trip_id = $2
//
// 지키는 규칙(스키마와 같아야 하는 것):
//   · token_hash 는 unique — 같은 해시를 두 번 넣지 않는다
//   · 폐기는 행 삭제가 아니라 revoked_at 기록
//   · 원문 토큰은 **어디에도 저장하지 않는다** (TripInvite.token 은 발급 응답에서만 채워짐)
import type { TripInvite, TripRole } from "@/types";

/** 저장되는 행. 스키마의 trip_invites 한 줄과 같다 — 원문 토큰 칼럼은 없다. */
interface InviteRow {
  id: string;
  tripId: string;
  tokenHash: string;
  role: Exclude<TripRole, "owner">;
  label: string | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

/**
 * dev 서버는 파일을 고칠 때마다 모듈을 다시 평가한다. 모듈 지역변수에 담아 두면
 * 저장할 때마다 발급해 둔 링크가 전부 사라져서, 폐기를 확인하려고 매번 다시 발급해야 한다.
 * globalThis 에 걸어 두면 리로드를 건너 살아남는다 (rateLimit 과 달리 수명이 길어야 한다).
 */
const BAG = globalThis as unknown as { __tripInvites?: Map<string, InviteRow> };
const rows: Map<string, InviteRow> = (BAG.__tripInvites ??= new Map());

/** 행 → 화면·API 가 쓰는 형태. 해시는 **내보내지 않는다**(토큰 복원 단서를 줄 이유가 없다). */
function toInvite(row: InviteRow, token: string | null = null): TripInvite {
  return {
    id: row.id,
    tripId: row.tripId,
    role: row.role,
    label: row.label,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    token,
  };
}

export interface InsertInviteInput {
  tripId: string;
  /** 원문이 아니라 해시. 해싱은 부르는 쪽(라우트)이 invite.ts 로 한다. */
  tokenHash: string;
  role: Exclude<TripRole, "owner">;
  label: string | null;
  expiresAt: string | null;
}

/**
 * 링크 한 줄 추가. 돌려주는 TripInvite 의 token 은 **null** 이다 —
 * 원문을 아는 건 호출한 라우트뿐이고, 저장소는 원문을 본 적도 없어야 한다.
 */
export function insertInvite(
  input: InsertInviteInput,
  now: () => number = Date.now,
): TripInvite {
  if (rows.has(input.tokenHash)) {
    // 128bit 랜덤이 겹칠 확률은 사실상 0이다. 그래도 unique 제약을 흉내 내 둔다 —
    // 난수 주입(테스트)이나 나중의 짧은 토큰 실험에서 조용히 덮어쓰는 걸 막는다.
    throw new Error("이미 있는 초대 링크입니다.");
  }
  const row: InviteRow = {
    id: `inv_${crypto.randomUUID()}`,
    tripId: input.tripId,
    tokenHash: input.tokenHash,
    role: input.role,
    label: input.label,
    createdAt: new Date(now()).toISOString(),
    expiresAt: input.expiresAt,
    revokedAt: null,
  };
  rows.set(row.tokenHash, row);
  return toInvite(row);
}

/** 이 여행의 링크 전부. 최신순 — 방금 만든 게 맨 위에 와야 한다. */
export function listInvites(tripId: string): TripInvite[] {
  return [...rows.values()]
    .filter((r) => r.tripId === tripId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => toInvite(r));
}

/** 해시로 역조회. 못 찾으면 null — 쓸 수 있는 링크인지(폐기·만료)는 invite.ts 가 판정한다. */
export function findInviteByHash(tokenHash: string): TripInvite | null {
  const row = rows.get(tokenHash);
  return row ? toInvite(row) : null;
}

/**
 * 폐기. tripId 를 **같이 받는** 이유: id 만으로 지우면 남의 여행 링크 id 를 알아낸 사람이
 *   그걸 끊을 수 있다. 조건을 두 개로 두면 "내 여행의 링크"만 끊어진다.
 *
 * 이미 폐기된 링크는 시각을 **덮어쓰지 않는다** — 처음 끊은 시점이 기록이다.
 */
export function revokeInvite(
  tripId: string,
  inviteId: string,
  now: () => number = Date.now,
): TripInvite | null {
  for (const row of rows.values()) {
    if (row.id !== inviteId || row.tripId !== tripId) continue;
    if (!row.revokedAt) row.revokedAt = new Date(now()).toISOString();
    return toInvite(row);
  }
  return null;
}

/** 테스트·목업 초기화용. 운영 코드에서 부를 일은 없다. */
export function resetInvites(): void {
  rows.clear();
}
