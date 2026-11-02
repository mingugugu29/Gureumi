// 환경변수 검증 (zod). 서버/클라이언트 분리.
// 모듈 로드 시점이 아니라 "호출 시점"에 지연 파싱한다.
//   → 키 없는 환경(next build, CI)에서 import만으로 throw 되는 것을 방지.
import { z } from "zod";

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY: z.string().min(1),
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  GOOGLE_PLACES_API_KEY: z.string().min(1),
  PLACES_CACHE_TTL_DAYS: z.coerce.number().int().positive().max(30).default(30),
  // Nearby 결과 캐시 TTL. 비용절감↔신선도 균형(기본 7일). Google 정책상 30 이하만 허용.
  NEARBY_CACHE_TTL_DAYS: z.coerce.number().int().positive().max(30).default(7),
});

let cachedClientEnv: z.infer<typeof publicSchema> | null = null;
let cachedServerEnv: z.infer<typeof serverSchema> | null = null;

/** 클라이언트/서버 공통으로 안전하게 노출 가능한 공개 환경변수(지연 파싱). */
export function clientEnv() {
  if (cachedClientEnv) return cachedClientEnv;
  cachedClientEnv = publicSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY:
      process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY,
  });
  return cachedClientEnv;
}

/**
 * 서버 전용 환경변수(지연 파싱). 서버 라우트/서버 컴포넌트에서만 호출할 것.
 * 클라이언트에서 호출되면 키가 undefined라 파싱이 실패한다(누출 방지).
 */
export function serverEnv() {
  if (cachedServerEnv) return cachedServerEnv;
  cachedServerEnv = serverSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    GOOGLE_PLACES_API_KEY: process.env.GOOGLE_PLACES_API_KEY,
    PLACES_CACHE_TTL_DAYS: process.env.PLACES_CACHE_TTL_DAYS,
    NEARBY_CACHE_TTL_DAYS: process.env.NEARBY_CACHE_TTL_DAYS,
  });
  return cachedServerEnv;
}
