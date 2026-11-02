// 경량 레이트리밋(IP별 고정 윈도). Google 호출 등 비용/남용 통제용.
// 주의: 인메모리라 서버 인스턴스별로 카운트된다(서버리스 스케일아웃 시 인스턴스마다 별도).
//   MVP 기본 방어용. 강한 보장이 필요하면 Upstash/Redis 등 외부 스토어로 교체.

interface Bucket {
  count: number;
  resetAt: number; // epoch ms
}

const buckets = new Map<string, Bucket>();

// 만료 버킷 정리(메모리 누수 방지). 고유 키가 무한히 쌓이지 않도록 주기적으로 sweep.
const SWEEP_INTERVAL_MS = 60_000;
let lastSweepAt = 0;

function sweepExpired(t: number): void {
  if (t - lastSweepAt < SWEEP_INTERVAL_MS) return;
  lastSweepAt = t;
  for (const [key, bucket] of buckets) {
    if (t >= bucket.resetAt) buckets.delete(key);
  }
}

export interface RateLimitOptions {
  /** 윈도당 최대 허용 횟수. */
  limit: number;
  /** 윈도 길이(ms). */
  windowMs: number;
  /** 시간 주입(테스트용). 기본 Date.now. */
  now?: () => number;
}

export interface RateLimitResult {
  ok: boolean;
  /** 남은 허용 횟수. */
  remaining: number;
  /** 다음 윈도까지 남은 초(차단 시 Retry-After 용). */
  retryAfterSec: number;
}

/**
 * key(보통 IP)에 대해 고정 윈도 카운트를 증가시키고 허용 여부를 반환.
 * 순수하지 않음(모듈 내 Map 상태) — now 주입으로 테스트 가능.
 */
export function rateLimit(
  key: string,
  { limit, windowMs, now = Date.now }: RateLimitOptions,
): RateLimitResult {
  const t = now();
  sweepExpired(t);
  const existing = buckets.get(key);

  if (!existing || t >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: t + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  if (existing.count >= limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - t) / 1000)),
    };
  }

  existing.count += 1;
  return { ok: true, remaining: limit - existing.count, retryAfterSec: 0 };
}

/**
 * 요청에서 클라이언트 IP 추정. 식별 불가 시 'unknown'.
 * x-real-ip는 Vercel 등 플랫폼이 실제 연결 IP로 설정하므로 위조가 어렵다 → 우선 신뢰.
 * x-forwarded-for 첫 토큰은 클라이언트가 위조할 수 있어(레이트리밋 우회) 플랫폼 헤더가 없을 때만 폴백.
 */
export function clientIp(req: Request): string {
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return "unknown";
}

/** 테스트/유지보수용: 누적 버킷 초기화. */
export function resetRateLimit(): void {
  buckets.clear();
  lastSweepAt = 0;
}
