-- 0002_rls.sql
-- Critical 보안: 모든 public 테이블에 RLS(Row Level Security) 활성화.
--
-- 현 아키텍처: 앱의 모든 DB 접근은 서버 라우트(app/api/*, 서버 컴포넌트)의
--   service_role 키로만 이루어진다(lib/supabase.ts serverClient). service_role 은
--   RLS 를 우회하므로 기존 서버 로직은 영향이 전혀 없다.
--
-- 문제: RLS 가 꺼져 있으면 브라우저에 노출되는 anon 키(NEXT_PUBLIC_*)로 Supabase REST
--   를 직접 호출해 courses/feedback/events/places_cache 등 모든 테이블을 읽고 쓸 수 있다.
--
-- 해결(deny by default): 전 테이블 RLS 활성화 + anon/authenticated 용 정책 미부여.
--   정책이 없는 RLS 테이블은 service_role 외 모든 롤의 행 접근이 거부된다.
--   향후 비로그인/로그인 정책(§12) 확정 시, 필요한 최소 정책만 명시적으로 추가한다.

alter table moods        enable row level security;
alter table mood_rules   enable row level security;
alter table places       enable row level security;
alter table places_cache enable row level security;
alter table courses      enable row level security;
alter table course_slots enable row level security;
alter table feedback     enable row level security;
alter table events       enable row level security;

-- 주의: 의도적으로 anon/authenticated 정책을 만들지 않는다(전면 차단).
--   브라우저에서의 직접 DB 접근이 필요해지면(예: 공개 무드 목록 read-only),
--   아래 예시처럼 해당 테이블에만 최소 범위 정책을 추가할 것:
--
--   create policy "moods are publicly readable"
--     on moods for select to anon, authenticated using (true);
