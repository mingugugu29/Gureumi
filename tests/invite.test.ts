import { describe, expect, it } from "vitest";
import {
  EXPIRY_PRESETS,
  INVITE_LABEL_MAX,
  INVITE_TOKEN_BYTES,
  INVITE_TOKEN_LENGTH,
  createInviteToken,
  expiresAtFrom,
  hashInviteToken,
  inviteLabelTooLong,
  inviteStatus,
  inviteTokenFromBytes,
  inviteUrl,
  isExpiryDays,
  isInviteToken,
  isInviteUsable,
  joinDenialReason,
  normalizeInviteLabel,
  originalExpiryDays,
} from "@/modules/party/invite";

/** 0,1,2,… 바이트 — 고정값이라 기대 문자열을 적어 둘 수 있다. */
function seqBytes(n: number): Uint8Array {
  return new Uint8Array(Array.from({ length: n }, (_, i) => i));
}

const DAY_MS = 24 * 60 * 60 * 1000;

describe("토큰 생성", () => {
  it("16바이트를 22글자 base64url 로 만든다", () => {
    const token = inviteTokenFromBytes(seqBytes(INVITE_TOKEN_BYTES));
    expect(token).toHaveLength(INVITE_TOKEN_LENGTH);
    // base64url 글자만 — 주소에 그대로 실려야 하므로 +, /, = 가 있으면 안 된다
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("같은 바이트는 같은 토큰, 1바이트만 달라도 다른 토큰", () => {
    const a = inviteTokenFromBytes(seqBytes(16));
    const b = inviteTokenFromBytes(seqBytes(16));
    const changed = seqBytes(16);
    changed[15] = 255;
    expect(a).toBe(b);
    expect(inviteTokenFromBytes(changed)).not.toBe(a);
  });

  it("남는 바이트는 무시하고 앞 16바이트만 쓴다", () => {
    expect(inviteTokenFromBytes(seqBytes(40))).toBe(
      inviteTokenFromBytes(seqBytes(16)),
    );
  });

  it("재료가 부족하면 조용히 짧은 토큰을 만들지 않고 던진다", () => {
    expect(() => inviteTokenFromBytes(seqBytes(15))).toThrow(/부족/);
  });

  it("난수를 주입할 수 있다(발급 경로도 같은 포맷을 쓴다)", () => {
    const token = createInviteToken(() => seqBytes(INVITE_TOKEN_BYTES));
    expect(token).toBe(inviteTokenFromBytes(seqBytes(INVITE_TOKEN_BYTES)));
  });

  it("실제 난수로 뽑아도 모양 검사를 통과한다", () => {
    expect(isInviteToken(createInviteToken())).toBe(true);
  });
});

describe("isInviteToken — 해시하기 전의 문지기", () => {
  const valid = inviteTokenFromBytes(seqBytes(16));

  it("우리가 만든 토큰만 통과시킨다", () => {
    expect(isInviteToken(valid)).toBe(true);
  });

  it.each([
    ["빈 문자열", ""],
    ["짧은 것", valid.slice(0, 21)],
    ["긴 것", valid + "A"],
    ["base64url 아닌 글자", "!".repeat(INVITE_TOKEN_LENGTH)],
    ["주소에서 잘린 꼴", valid.slice(0, 10) + "…"],
  ])("거른다: %s", (_name, value) => {
    expect(isInviteToken(value)).toBe(false);
  });

  it.each([null, undefined, 123, {}, []])("문자열이 아니면 거른다: %s", (v) => {
    expect(isInviteToken(v)).toBe(false);
  });
});

describe("hashInviteToken", () => {
  it("sha256 소문자 hex 를 준다", async () => {
    // 알려진 값으로 알고리즘 자체를 고정한다
    expect(await hashInviteToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("같은 토큰은 같은 해시 — 들어온 토큰을 해시해 비교할 수 있다", async () => {
    const token = inviteTokenFromBytes(seqBytes(16));
    expect(await hashInviteToken(token)).toBe(await hashInviteToken(token));
  });

  it("해시에서 토큰이 보이지 않는다", async () => {
    const token = inviteTokenFromBytes(seqBytes(16));
    const hash = await hashInviteToken(token);
    expect(hash).not.toContain(token);
    expect(hash).toHaveLength(64);
  });
});

describe("inviteUrl", () => {
  it("origin + /join/<token>", () => {
    expect(inviteUrl("https://ex.com", "abc")).toBe("https://ex.com/join/abc");
  });

  it("origin 끝의 슬래시를 겹치지 않게 떼어낸다", () => {
    expect(inviteUrl("https://ex.com/", "abc")).toBe("https://ex.com/join/abc");
    expect(inviteUrl("https://ex.com///", "abc")).toBe(
      "https://ex.com/join/abc",
    );
  });
});

describe("메모 정리", () => {
  it("비어 있으면 null — 대체값을 끼워 넣지 않는다", () => {
    expect(normalizeInviteLabel("")).toBeNull();
    expect(normalizeInviteLabel("   ")).toBeNull();
  });

  it("앞뒤 공백·연속 공백을 정돈한다", () => {
    expect(normalizeInviteLabel("  카톡   방용 ")).toBe("카톡 방용");
  });

  it("보이지 않는 문자를 걷어낸다", () => {
    expect(normalizeInviteLabel("카톡​방용")).toBe("카톡방용");
  });

  it("줄바꿈은 공백으로 — 글자가 붙어버리지 않게", () => {
    expect(normalizeInviteLabel("카톡\n방용")).toBe("카톡 방용");
  });

  it(`${INVITE_LABEL_MAX}자까지만 남기고 잘렸음을 알린다`, () => {
    const long = "가".repeat(INVITE_LABEL_MAX + 5);
    expect(normalizeInviteLabel(long)).toHaveLength(INVITE_LABEL_MAX);
    expect(inviteLabelTooLong(long)).toBe(true);
    expect(inviteLabelTooLong("카톡방용")).toBe(false);
  });

  it("이모지가 쪼개지지 않는다", () => {
    expect(normalizeInviteLabel("가족👨‍👩‍👧")).toContain("👨");
  });
});

describe("만료", () => {
  const now = Date.parse("2026-11-02T00:00:00.000Z");

  it("고를 수 있는 값만 통과시킨다", () => {
    for (const preset of EXPIRY_PRESETS) {
      expect(isExpiryDays(preset.days)).toBe(true);
    }
    expect(isExpiryDays(1)).toBe(false);
    expect(isExpiryDays("30")).toBe(false);
    expect(isExpiryDays(undefined)).toBe(false);
  });

  it("무기한은 null", () => {
    expect(expiresAtFrom(null, now)).toBeNull();
  });

  it("일수를 더한 ISO 를 준다", () => {
    expect(expiresAtFrom(7, now)).toBe("2026-11-09T00:00:00.000Z");
    expect(expiresAtFrom(30, now)).toBe("2026-12-02T00:00:00.000Z");
  });
});

describe("originalExpiryDays — 재발급이 쓸 원래 폭", () => {
  const createdAt = "2026-11-02T00:00:00.000Z";

  it("무기한이면 무기한", () => {
    expect(originalExpiryDays({ createdAt, expiresAt: null })).toBeNull();
  });

  it("발급 당시의 폭을 복원한다", () => {
    expect(
      originalExpiryDays({ createdAt, expiresAt: expiresAtFrom(7, Date.parse(createdAt)) }),
    ).toBe(7);
    expect(
      originalExpiryDays({ createdAt, expiresAt: expiresAtFrom(30, Date.parse(createdAt)) }),
    ).toBe(30);
  });

  it("남은 기간이 아니라 원래 폭이다 — 거의 다 쓴 링크도 30일로 되살아난다", () => {
    const almostOver = new Date(Date.parse(createdAt) + 30 * DAY_MS).toISOString();
    expect(originalExpiryDays({ createdAt, expiresAt: almostOver })).toBe(30);
  });

  it("프리셋에 없는 폭은 가장 가까운 쪽으로 — 재발급을 실패시키지 않는다", () => {
    const odd = new Date(Date.parse(createdAt) + 9 * DAY_MS).toISOString();
    expect(originalExpiryDays({ createdAt, expiresAt: odd })).toBe(7);
    const odd2 = new Date(Date.parse(createdAt) + 25 * DAY_MS).toISOString();
    expect(originalExpiryDays({ createdAt, expiresAt: odd2 })).toBe(30);
  });
});

describe("inviteStatus", () => {
  const now = Date.parse("2026-11-02T00:00:00.000Z");
  const future = new Date(now + DAY_MS).toISOString();
  const past = new Date(now - DAY_MS).toISOString();

  it("기간이 남아 있으면 사용 중", () => {
    expect(inviteStatus({ revokedAt: null, expiresAt: future }, now)).toBe(
      "active",
    );
  });

  it("무기한도 사용 중", () => {
    expect(inviteStatus({ revokedAt: null, expiresAt: null }, now)).toBe(
      "active",
    );
  });

  it("기간이 지나면 만료", () => {
    expect(inviteStatus({ revokedAt: null, expiresAt: past }, now)).toBe(
      "expired",
    );
  });

  it("만료 시각 **정각**에 이미 만료다 — 경계에서 열리면 안 된다", () => {
    const exact = new Date(now).toISOString();
    expect(inviteStatus({ revokedAt: null, expiresAt: exact }, now)).toBe(
      "expired",
    );
  });

  it("폐기가 만료를 이긴다 — 사람이 끊은 사실이 화면에서 사라지면 안 된다", () => {
    expect(inviteStatus({ revokedAt: past, expiresAt: past }, now)).toBe(
      "revoked",
    );
  });

  it("쓸 수 있는 건 active 뿐", () => {
    expect(isInviteUsable({ revokedAt: null, expiresAt: future }, now)).toBe(true);
    expect(isInviteUsable({ revokedAt: past, expiresAt: future }, now)).toBe(false);
    expect(isInviteUsable({ revokedAt: null, expiresAt: past }, now)).toBe(false);
  });
});

describe("joinDenialReason", () => {
  it("쓸 수 있으면 이유가 없다", () => {
    expect(joinDenialReason("active")).toBeNull();
  });

  it("폐기와 만료를 다르게 말한다 — 받는 사람이 할 행동이 다르다", () => {
    expect(joinDenialReason("revoked")).not.toBe(joinDenialReason("expired"));
  });

  it("주소가 잘못된 경우는 다시 복사하라고 말한다", () => {
    expect(joinDenialReason("unknown")).toMatch(/복사/);
  });
});
