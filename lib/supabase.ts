// Supabase 클라이언트 팩토리.
// - browserClient: 브라우저(anon 키, RLS 적용)
// - serverClient:  서버 라우트(service_role 키, RLS 우회) — 서버에서만 호출
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { clientEnv, serverEnv } from "./env";

let browserSingleton: SupabaseClient | null = null;

/** 브라우저용 클라이언트(anon). RLS 정책으로 보호된다. */
export function browserClient(): SupabaseClient {
  if (browserSingleton) return browserSingleton;
  const env = clientEnv();
  browserSingleton = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  return browserSingleton;
}

/**
 * 서버 전용 클라이언트(service_role). 절대 클라이언트 번들에 포함 금지.
 * 매 요청마다 새로 생성(세션 공유 방지).
 */
export function serverClient(): SupabaseClient {
  const env = serverEnv();
  return createClient(
    clientEnv().NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
}
