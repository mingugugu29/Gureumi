import { describe, expect, it } from "vitest";
import {
  GUEST_ID_BYTES,
  NICKNAME_FALLBACK,
  NICKNAME_MAX,
  checkNickname,
  createGuestId,
  guestIdFromBytes,
  isGuestId,
  normalizeNickname,
  parseVoterKey,
  sameActor,
  toVoterKey,
} from "@/modules/party/identity";

/** 고정 바이트 발생기 — 테스트가 난수에 흔들리지 않게 주입한다. */
function fixedBytes(fill: number) {
  return (n: number) => new Uint8Array(n).fill(fill);
}

describe("게스트 ID", () => {
  it("접두어 + 16바이트 hex 모양이다", () => {
    const id = guestIdFromBytes(new Uint8Array(GUEST_ID_BYTES).fill(0xab));
    expect(id).toBe("g_" + "ab".repeat(GUEST_ID_BYTES));
    expect(isGuestId(id)).toBe(true);
  });

  it("재료가 모자라면 조용히 짧은 ID를 만들지 않고 던진다", () => {
    expect(() => guestIdFromBytes(new Uint8Array(4))).toThrow(/부족/);
  });

  it("난수 생성기를 주입할 수 있다", () => {
    expect(createGuestId(fixedBytes(0))).toBe("g_" + "00".repeat(GUEST_ID_BYTES));
  });

  it("실제 난수로 만들면 매번 다르다", () => {
    const ids = new Set(Array.from({ length: 50 }, () => createGuestId()));
    expect(ids.size).toBe(50);
  });

  it("모양이 틀린 값은 믿지 않는다", () => {
    expect(isGuestId("g_short")).toBe(false);
    expect(isGuestId("x_" + "ab".repeat(GUEST_ID_BYTES))).toBe(false);
    expect(isGuestId("g_" + "ZZ".repeat(GUEST_ID_BYTES))).toBe(false); // hex 아님
    expect(isGuestId("g_" + "ab".repeat(GUEST_ID_BYTES) + "ff")).toBe(false); // 너무 길다
    expect(isGuestId(null)).toBe(false);
    expect(isGuestId(123)).toBe(false);
  });
});

describe("투표키", () => {
  it("로그인 사용자는 u:, 게스트는 g: 로 직렬화한다", () => {
    expect(toVoterKey({ kind: "user", id: "uuid-1" })).toBe("u:uuid-1");
    expect(toVoterKey({ kind: "guest", id: "g_abc" })).toBe("g:g_abc");
  });

  it("왕복해도 같은 사람이다", () => {
    for (const actor of [
      { kind: "user", id: "uuid-1" },
      { kind: "guest", id: "g_abc" },
    ] as const) {
      expect(parseVoterKey(toVoterKey(actor))).toEqual(actor);
    }
  });

  it("모양이 틀리면 null — 권한 판정에 쓰이므로 추측하지 않는다", () => {
    expect(parseVoterKey("uuid-1")).toBeNull();
    expect(parseVoterKey("u:")).toBeNull();
    expect(parseVoterKey("")).toBeNull();
    expect(parseVoterKey("x:abc")).toBeNull();
  });

  it("콜론이 들어간 ID도 쪼개지지 않는다", () => {
    expect(parseVoterKey("g:a:b")).toEqual({ kind: "guest", id: "a:b" });
  });
});

describe("sameActor", () => {
  it("종류와 ID가 모두 같아야 같은 사람", () => {
    expect(
      sameActor({ kind: "guest", id: "x" }, { kind: "guest", id: "x" }),
    ).toBe(true);
    // 같은 문자열 ID라도 로그인 사용자와 게스트는 다른 사람이다
    expect(
      sameActor({ kind: "user", id: "x" }, { kind: "guest", id: "x" }),
    ).toBe(false);
  });

  it("null 끼리는 같다고 하지 않는다 — '작성자 없음'이 서로 일치하면 안 된다", () => {
    expect(sameActor(null, null)).toBe(false);
    expect(sameActor({ kind: "guest", id: "x" }, null)).toBe(false);
  });
});

describe("normalizeNickname", () => {
  it("앞뒤 공백을 떼고 연속 공백을 1칸으로 줄인다", () => {
    expect(normalizeNickname("  민  영  ")).toBe("민 영");
  });

  it(`${NICKNAME_MAX}자를 넘으면 자른다`, () => {
    expect(normalizeNickname("가".repeat(20))).toBe("가".repeat(NICKNAME_MAX));
  });

  it("줄바꿈·탭 같은 제어문자를 지운다", () => {
    expect(normalizeNickname("민\n영\t이")).toBe("민 영 이");
  });

  it("zero-width·bidi 문자를 지운다 — 남의 화면을 망치지 못하게", () => {
    expect(normalizeNickname("민​영")).toBe("민영");
    expect(normalizeNickname("‮민영")).toBe("민영");
    expect(normalizeNickname("﻿민영")).toBe("민영");
  });

  it("이모지는 쪼개지 않는다", () => {
    expect(normalizeNickname("민영🐱")).toBe("민영🐱");
    // 이모지 10개 = 12자 한도 안 (서로게이트 쌍을 2자로 세면 6개에서 잘린다)
    expect(Array.from(normalizeNickname("🐱".repeat(20))).length).toBe(
      NICKNAME_MAX,
    );
  });

  it("전부 공백이면 빈 문자열", () => {
    expect(normalizeNickname("   ")).toBe("");
    expect(normalizeNickname("​​")).toBe("");
  });
});

describe("checkNickname", () => {
  it("정상 입력은 그대로 통과하고 문제도 없다", () => {
    expect(checkNickname("민영")).toEqual({ value: "민영", problem: null });
  });

  it("비어 있으면 막지 않고 '익명'으로 참여시킨다", () => {
    const result = checkNickname("  ");
    expect(result.value).toBe(NICKNAME_FALLBACK);
    expect(result.problem).toBeTruthy();
  });

  it("너무 길면 줄이고 줄였다고 알려준다", () => {
    const result = checkNickname("가".repeat(20));
    expect(result.value).toHaveLength(NICKNAME_MAX);
    expect(result.problem).toContain(String(NICKNAME_MAX));
  });

  it("보이지 않는 문자만 지워진 경우는 '문제'로 보지 않는다", () => {
    // 길이가 한도 안이므로 사용자에게 알릴 것이 없다
    expect(checkNickname("민​영")).toEqual({ value: "민영", problem: null });
  });

  it("닉네임은 권한 근거가 아니다 — '주최자'라고 적어도 그냥 이름일 뿐", () => {
    expect(checkNickname("주최자").value).toBe("주최자");
  });
});

describe("publicGuestId — 쿠키(비밀)와 공개 ID 분리", () => {
  it("is stable, distinct from the secret, and cannot be used as a cookie", async () => {
    const { publicGuestId: pub, createGuestId: make, isGuestId: valid } = await import("@/modules/party/identity");
    const secret = make();
    const a = await pub(secret);
    expect(a).toBe(await pub(secret));
    expect(a).not.toContain(secret.slice(2));
    expect(a).toMatch(/^p_[0-9a-f]{32}$/);
    expect(valid(a)).toBe(false);
    expect(await pub(make())).not.toBe(a);
  });
});
