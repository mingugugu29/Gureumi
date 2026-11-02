import { afterEach, describe, expect, it } from "vitest";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/rateLimit";

afterEach(() => resetRateLimit());

describe("rateLimit (고정 윈도)", () => {
  it("limit 까지 허용하고 그 다음을 차단", () => {
    const opts = { limit: 3, windowMs: 1000, now: () => 1000 };
    expect(rateLimit("ip1", opts).ok).toBe(true); // 1
    expect(rateLimit("ip1", opts).ok).toBe(true); // 2
    const third = rateLimit("ip1", opts); // 3
    expect(third.ok).toBe(true);
    expect(third.remaining).toBe(0);
    const fourth = rateLimit("ip1", opts); // 4 → 차단
    expect(fourth.ok).toBe(false);
    expect(fourth.retryAfterSec).toBeGreaterThan(0);
  });

  it("키(IP)별로 독립 카운트", () => {
    const opts = { limit: 1, windowMs: 1000, now: () => 1000 };
    expect(rateLimit("a", opts).ok).toBe(true);
    expect(rateLimit("a", opts).ok).toBe(false);
    expect(rateLimit("b", opts).ok).toBe(true); // 다른 키는 영향 없음
  });

  it("윈도가 지나면 리셋", () => {
    let t = 1000;
    const opts = { limit: 1, windowMs: 1000, now: () => t };
    expect(rateLimit("ip", opts).ok).toBe(true);
    expect(rateLimit("ip", opts).ok).toBe(false);
    t = 2000; // 윈도 경과(resetAt=2000, t>=resetAt)
    expect(rateLimit("ip", opts).ok).toBe(true);
  });
});

describe("clientIp", () => {
  it("x-forwarded-for 의 첫 IP 사용", () => {
    const req = new Request("http://x", {
      headers: { "x-forwarded-for": "1.1.1.1, 2.2.2.2" },
    });
    expect(clientIp(req)).toBe("1.1.1.1");
  });

  it("x-real-ip(플랫폼 설정)를 x-forwarded-for 보다 우선", () => {
    const req = new Request("http://x", {
      headers: {
        "x-real-ip": "9.9.9.9",
        "x-forwarded-for": "1.1.1.1, 2.2.2.2", // 클라이언트 위조 가능 → 무시
      },
    });
    expect(clientIp(req)).toBe("9.9.9.9");
  });

  it("헤더 없으면 unknown", () => {
    expect(clientIp(new Request("http://x"))).toBe("unknown");
  });
});
