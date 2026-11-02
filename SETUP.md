# 외부 인프라 셋업 가이드 (오너 작업)

이 앱은 코드만으로는 동작하지 않고 **Supabase / Google Cloud / Vercel** 3개의 외부 리소스가 필요하다.
아래 순서대로 진행하면 로컬 실행 → 배포까지 끝난다. 표시된 환경변수 이름은 코드와 **정확히 일치**해야 한다.

> 로컬에서 키 없이 `npm run dev`를 띄우면 지도·주소검색·사진은 폴백(회색/그라데이션)으로 보인다 — 정상이다. 아래 셋업을 마치면 실제로 채워진다.

---

## 0. 한눈에 보는 환경변수

`.env.example`을 복사해 `.env.local`을 만들고 채운다.

```bash
cp .env.example .env.local
```

| 변수 | 어디서 | 노출 | 용도 |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase | 브라우저 OK | Supabase 프로젝트 URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase | 브라우저 OK (RLS로 보호) | anon 공개 키 |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase | **서버 전용·절대 노출 금지** | RLS 우회 서버 키 |
| `GOOGLE_PLACES_API_KEY` | Google Cloud | **서버 전용·절대 노출 금지** | Places(Nearby/Details/Photo) 호출 |
| `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` | Google Cloud | 브라우저 OK (리퍼러 제한 필수) | 지도 JS + 주소 자동완성 |
| `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` | Google Cloud | 브라우저 OK | 지도 Map ID(마커 렌더). 미설정 시 `DEMO_MAP_ID` 폴백 |
| `PLACES_CACHE_TTL_DAYS` | 직접 | — | 표시(Details) 캐시 TTL(일). **30 이하**만 허용 |
| `KMA_AUTH_KEY` | 기상청 API 허브 | **서버 전용** | 단기예보(날씨). 없으면 날씨만 숨김 |
| `NEARBY_CACHE_TTL_DAYS` | 직접 | — | Nearby 결과 캐시 TTL(일). 기본 7, **30 이하**. 반복 추천 시 Google Nearby 재호출 회피(비용 절감) |

> `NEXT_PUBLIC_` 접두사가 붙은 값은 브라우저 번들에 포함된다. 서버 전용 키(service_role, Places)에는 **절대 붙이지 말 것.**

---

## 0-1. 앱 안에서 키 넣기 — `/settings` (권장)

`.env.local` 을 직접 고치는 대신, **앱을 띄운 뒤 화면에서 키를 넣을 수 있다.**

```bash
npm run dev
# → http://localhost:3000/settings
```

| | 파일 방식(`.env.local`) | 화면 방식(`/settings`) |
|---|---|---|
| 서버 재시작 | 필요 | **불필요** |
| 유효성 확인 | 직접 호출해봐야 함 | **[연결 테스트] 버튼** |
| 저장 위치 | `.env.local` | `.runtime-keys.json` |

- 두 곳에 다 있으면 **화면에서 넣은 값이 이긴다.** ("입력했는데 왜 안 바뀌지?"를 없애기 위해)
- 저장 파일 `.runtime-keys.json` 은 `.gitignore` 에 등록돼 있어 **GitHub에 올라가지 않는다.**
- 비밀키는 화면에도 가려진 형태(`CgXm••••qFmQ`)로만 보인다. 서버가 원문을 내려주지 않는다.
- 이 화면은 **개발 환경에서만** 열린다. 배포본에서는 404다 (`app/settings/page.tsx`).

**[연결 테스트]** 는 실제로 그 API를 한 번 호출한다. 특히 기상청은
"키가 유효한 것"과 "그 API를 활용신청한 것"이 별개라서, 둘을 구분해서 알려준다.

> 지도 브라우저 키만은 서버에서 확인할 수 없다(리퍼러 제한 때문에 서버 호출이 거부된다).
> 저장한 뒤 `/trip/demo` 에서 지도가 뜨는지로 확인한다.

---

## 1. Supabase (DB + PostGIS)

### 1-1. 프로젝트 생성
1. https://supabase.com → 새 프로젝트 생성 (Region은 `Northeast Asia (Seoul)` 권장).
2. DB 비밀번호는 안전하게 보관.

### 1-2. PostGIS 활성화 + 마이그레이션 적용 (순서 중요)
Supabase 대시보드 → **SQL Editor**에서 아래 파일들을 **반드시 이 순서로** 실행한다.

1. `supabase/migrations/0001_init.sql` — PostGIS 확장 + 8개 테이블 + 무드 5종·규칙 시드
2. `supabase/migrations/0002_rls.sql` — 전 테이블 RLS 활성화 (보안 필수)
3. `supabase/migrations/0003_nearby_cache.sql` — Nearby 결과 캐시 테이블 + RLS (비용 절감)
4. `supabase/migrations/0004_trip_day_stop.sql` — v2 여행 루트/일행 테이블 6종 + RLS

> `0001`이 `create extension postgis`를 포함하므로 PostGIS를 따로 켤 필요는 없다.
> `0002`를 빼먹으면 anon 키로 DB가 그대로 노출된다 — **건너뛰지 말 것.**
> `0004`는 `0001`의 `places` 테이블을 참조하므로 반드시 `0001` 뒤에 실행한다.

### 1-2b. (선택) 기상청 날씨 — `KMA_AUTH_KEY`

날씨 표시를 쓰려면 필요하다. **안 넣어도 앱은 정상 동작**하고 날씨 칸만 비워진다.

> 💡 **더 쉬운 방법**: 앱을 띄운 뒤 <http://localhost:3000/settings> 에서 입력하면 된다.
> 파일을 고칠 필요도, 서버를 다시 켤 필요도 없다. (위 §0-1 참고)

1. [기상청 API 허브](https://apihub.kma.go.kr) 가입·로그인 → 마이페이지에서 **인증키** 복사
2. **"단기예보 조회서비스"를 활용신청** 한다 — 이걸 빠뜨리면 키가 멀쩡해도 403이 뜬다
3. `.env.local` 의 `KMA_AUTH_KEY=` 에 붙여넣기 (또는 `/settings` 화면에 입력)

> ⚠️ **공공데이터포털(data.go.kr)과 헷갈리지 말 것.** 둘은 다른 포털이고 키도 다르다.
> - API 허브: 파라미터 `authKey`, 키가 짧다 ← **이 앱이 쓰는 쪽**
> - 공공데이터포털: 파라미터 `serviceKey`, 키가 80자 안팎
>
> 🔑 이 키는 **서버 라우트(`app/api/weather`)에서만** 읽는다. `NEXT_PUBLIC_` 접두어가 없으므로
> 브라우저 번들에 포함되지 않는다.
>
> ⚠️ **단기예보는 약 3일치만 제공된다.** 한 달 뒤 여행 날짜에는 예보가 없고,
> 화면에는 "예보 아직 없음"으로 솔직히 표시된다(값을 추정하지 않는다).

### 1-3. 키 복사
대시보드 → **Project Settings → API**:
- `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
- `anon public` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `service_role` (secret) → `SUPABASE_SERVICE_ROLE_KEY`

### 1-4. 적용 확인
SQL Editor에서:
```sql
select count(*) from moods;        -- 5 이어야 함
select count(*) from mood_rules;   -- 시드 규칙 수(>0)
-- RLS 적용 확인: 아래가 모두 true 여야 함
select tablename, rowsecurity from pg_tables where schemaname='public';
```

> 로그인 기능(Supabase Auth)은 현재 MVP에 없다(모든 코스가 익명). §12에서 비로그인/로그인 정책 확정 시 도입.

---

## 2. Google Maps Platform (키 2종)

https://console.cloud.google.com → 프로젝트 생성 → **결제 계정 연결**(필수, 무료 크레딧 제공).

### 2-1. API 활성화
**APIs & Services → Library**에서 아래를 활성화:
- **Maps JavaScript API** (브라우저 지도)
- **Places API (New)** (Nearby / Details / **Photo**)
  - 주소 자동완성도 Places API를 사용하므로 반드시 켠다.

### 2-2. 키 ① 서버용 — `GOOGLE_PLACES_API_KEY`
1. **Credentials → Create credentials → API key**.
2. **Application restrictions**: `None` (서버↔Google 서버 호출이라 리퍼러/IP 제한 부적합. 대신 절대 노출 금지로 보호).
3. **API restrictions**: **Places API (New)** 만 허용.
4. 이 키는 서버 라우트(`/api/places/*`, `/api/course/recommend`)에서만 쓰이며 브라우저에 나가지 않는다.

### 2-3. 키 ② 브라우저용 — `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`
1. 새 API key 생성.
2. **Application restrictions**: `Websites (HTTP referrers)` →
   - `http://localhost:3000/*` (로컬 개발)
   - `https://<your-app>.vercel.app/*` (배포 후 도메인 추가)
   - 커스텀 도메인이 있으면 함께 추가.
3. **API restrictions**: **Maps JavaScript API** + **Places API (New)** (자동완성용).

### 2-4. Map ID — `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`
지도 마커는 AdvancedMarkerElement를 쓰며 **Map ID가 필요**하다.
1. **Google Maps Platform → Map Management → Create Map ID** (Map type: **JavaScript / Vector**).
2. 생성된 ID를 `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`에 입력.
3. 설정하지 않아도 코드가 `DEMO_MAP_ID`로 폴백해 동작하지만, 스타일·분석을 위해 전용 ID 권장.

### 2-5. 비용 통제 (중요)
- **Billing → Budgets & alerts**: 월 예산 + 알림(50/90/100%) 설정.
- **APIs & Services → 각 API → Quotas**: 일일 호출 상한을 낮게 걸어 폭주 방지.
- 앱 자체에도 IP별 레이트리밋이 있다: recommend 20/분, nearby 30/분, details·photo·feedback·events 각 60/분. 사진은 추가로 30일 브라우저 캐시.
- 정책상 `place_id`만 영구저장, Google 콘텐츠는 `places_cache`·`nearby_cache` TTL ≤ 30일. (코드가 이미 준수)
- **Nearby 결과 캐시**(`nearby_cache`, 기본 7일): 같은 지역·반경 반복 추천 시 최대 비용원인 Nearby Search 재호출을 건너뛴다 → 무료 한도(5,000/월)를 훨씬 오래 유지.

---

## 3. 로컬 실행

```bash
npm install
# .env.local 채운 뒤
npm run dev          # http://localhost:3000
```

검증:
- `npm run typecheck` / `npm run test` (50개) / `npm run build` 통과
- 홈에서 주소 검색 → 자동완성 → 지도 핀 이동
- 무드 선택 → "코스 추천받기" → 맛집/카페/놀거리 3곳 + 사진 표시
- 저장/공유 → `/course/<slug>` 링크 복원

> **모바일 미리보기**: 오너 환경은 Windows라 iOS 시뮬레이터가 없다. `cloudflared tunnel --url http://localhost:3000`로 임시 URL을 만들어 사파리에서 확인한다. (이때 그 임시 도메인을 브라우저 키 리퍼러에 추가해야 지도가 뜬다.)

---

## 4. Vercel 배포

1. https://vercel.com → 저장소 import (Framework: Next.js 자동 감지).
2. **Settings → Environment Variables**에 0번 표의 6개 변수를 모두 등록.
   - `NEXT_PUBLIC_*` 3개 + 서버 전용 3개. 서버 전용은 절대 `NEXT_PUBLIC_` 붙이지 않는다.
   - Production / Preview 환경 모두 필요하면 각각 등록.
3. Deploy.
4. 배포 도메인(`https://<app>.vercel.app`)을 **브라우저 키 HTTP 리퍼러 제한에 추가**(2-3). 안 하면 배포본에서 지도가 안 뜬다.
5. 재배포 후 실데이터로 5개 무드 각각 코스 생성 확인.

---

## 5. 셋업 체크리스트

- [ ] Supabase 프로젝트 생성 (Seoul)
- [ ] `0001_init.sql` → `0002_rls.sql` → `0003_nearby_cache.sql` → `0004_trip_day_stop.sql` 적용 (순서 준수)
- [ ] `moods=5`, RLS `rowsecurity=true` 확인
- [ ] Supabase 키 3개 입력
- [ ] Google: Maps JS API + Places API (New) 활성화
- [ ] 서버 키(API 제한: Places New, 노출 금지)
- [ ] 브라우저 키(리퍼러 제한 + Maps JS·Places)
- [ ] Map ID 생성(Vector) → `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` (미설정 시 DEMO 폴백)
- [ ] 예산 알림 + 일일 쿼터 상한
- [ ] `.env.local` 6개 값 채움 → 로컬 동작 확인
- [ ] Vercel 환경변수 등록 → 배포 → 도메인 리퍼러 추가
- [ ] 실데이터 수동 verify (5개 무드 코스 생성)

---

## 6. §12 오너 결정 (2026-07-02 확정)

셋업과 별개였던 제품 결정 3건은 확정됨:
- ✅ **시작 도시 = 성수**: 지도 기본 중심이 성수(`modules/map/MapView.tsx` `DEFAULT_CENTER = {37.5447, 127.0557}`).
- ✅ **비로그인 = 완전 익명 MVP**: 로그인 없이 익명 저장 + slug 공유. "링크 소지자=열람 가능"을 ShareButton에 솔직 표기. (로그인/보관함은 검증 후 Phase2)
- ✅ **무드 임계값 = 0.66 / 0.33 현행 유지**(`modules/mood/rules.ts`). 실데이터 점수분포 확인 후 튜닝.
