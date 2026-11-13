# 구르미 (Gureumi)

<img src="public/icon-192.png" width="72" alt="구르미" />

**N일 여행 루트를 짜고 일행과 링크로 같이 보는 앱**(v2). 슬라임 동행 캐릭터 **구르미**가 그날 날씨를 입고 따라다닌다. 여행지·날짜만 정하면 Day별 일정표가 만들어지고,
초대 링크로 일행을 불러 장소를 담고 👍 를 모은다.

> v1(숙소+무드 → 맛집·카페·놀거리 3곳 데이트 코스)은 `/date-course` 에 남아 있고 V4 후 제거 예정.

> 기획/계획 원본: `../.omc/specs/deep-interview-dating-course-app.md`, `../.omc/plans/dating-course-app-mvp.md`

## 스택

- Next.js (App Router) + TypeScript + Tailwind
- Supabase (PostgreSQL + PostGIS + Auth)
- Google Maps Platform (Maps JS API + Places API New)
- Vercel 배포

## 디렉터리 구조

```
app/                  # Next.js App Router (UI 라우트 + 서버 API)
  page.tsx            # [v2] 홈 — 앱의 첫 화면(여행 루트 플래너 입구)
  trip/ join/         # [v2] 표지·편집기 / 초대 링크 도착
  date-course/        # [v1] 데이트 코스 추천 — V4 후 이 폴더째 제거
  api/                # 서버 라우트 (Google 키 서버 보관)
modules/              # 도메인 로직 (UI 비의존, 테스트 용이)
  location/           # 위치입력 (geocode, radius)
  recommendation/     # 추천엔진 (nearby, category, ranking)
  mood/               # 무드필터 (rules, score, labels)
  geo/                # 거리 계산 공용 (haversine, pathDistance)
  course/             # [v1] 코스구성 (compose, swap) — v2 완성 후 제거 예정
  trip/               # [v2] 여행 루트 (sortKey, reorder, schedule, candidates, route, placeFromSearch)
  party/              # [v2] 일행 (permissions, identity, invite, inviteStore, tripAccess, text)
  weather/            # [v2] 날씨 (openMeteo 기본 + kma 덮어쓰기, merge, useWeather, scene)
  settings/           # 런타임 키 저장소 (keySpec는 의존성 0 — 클라이언트와 공유)
  shell/              # 화면 전환 방향 기억
  map/                # 지도표시 (MapView, markers)
components/           # 재사용 UI (home/ shell/ trip/ party/ settings/)
lib/                  # supabase 클라이언트, places 캐시, analytics, env
types/                # 도메인 타입
supabase/migrations/  # DB 스키마 마이그레이션 SQL
```

## 시작하기

```bash
npm install
cp .env.example .env.local   # 값 채우기 (아래 외부 설정 참고)
npm run dev
```

> ⚠️ **`npm run dev` 가 떠 있는 동안 `npm run build` 를 돌리지 말 것.**
> 둘 다 같은 `.next/` 를 쓰기 때문에, 빌드가 dev 서버가 참조하던 청크를 덮어써서
> `Cannot find module './331.js'` 같은 500 에러가 난다.
> 이미 났다면: dev 서버 종료 → `.next` 폴더 삭제 → `npm run dev` 재시작.
> (빌드를 확인하려면 dev 를 먼저 끄고 돌린다.)

## 외부 설정 (오너 작업)

코드 실행 전 Supabase / Google Cloud / Vercel 셋업이 필요합니다.
**전체 단계별 가이드는 [`SETUP.md`](./SETUP.md)** 를 참고하세요. 요약:

1. **Supabase**: 프로젝트 생성 → `supabase/migrations/0001_init.sql` → `0002_rls.sql` **순서대로** 적용(0002=RLS 보안, 필수) → URL/anon/service_role 키 입력
2. **Google Cloud**: Maps JavaScript API + Places API (New) 활성화 → 키 2종(서버 Places / 브라우저 Maps, 리퍼러 제한) → 예산 알림·쿼터 상한
3. **Vercel**: 저장소 연결 → 환경변수 등록 → 배포 도메인을 브라우저 키 리퍼러에 추가

## 핵심 정책 (반드시 준수)

- 장소의 **영구 식별자는 `place_id`만** 저장. 이름/평점/사진 등 Google 콘텐츠는 `places_cache`에 TTL ≤ 30일로만 보관.
- 모든 Places 호출은 **FieldMask로 필요한 필드만** 요청.
- 무드는 "정답"이 아니라 **"근사치/가능성"으로 솔직 표기**.

## 진행 현황

### v1 — 하루 코스 (완료)

- [x] Step 1~6 전부 구현 — 셋업·DB / 위치입력·지도 / 추천엔진 / 무드필터 / 코스구성 / 저장·공유·KPI
- [x] 코드리뷰 18건(Critical 2 · High 5 · Medium 4 · Low 다수) 해소, deprecated Google API 2종 마이그레이션
- [x] 지도·숙소 핀·주소검색 위젯 **실키로 동작 확인**
- [ ] ⛔ **실행에 필요한 외부 셋업 미완** — 서버 `GOOGLE_PLACES_API_KEY` + Supabase 3키 미입력,
      마이그레이션 미적용 → 코스 추천은 503 폴백 상태. [`SETUP.md`](./SETUP.md) 참고

### v2 — 여행 루트 플래너 + 일행 ([기획서](../07_제품기획_v2_여행루트_일행.md))

- [x] **V1** — DB 스키마 `supabase/migrations/0004_trip_day_stop.sql` (적용은 외부 셋업 후)
- [x] **V2** — v2 도메인 타입 + `modules/trip/` (정렬키·드래그·일정·후보·동선), `modules/geo/` 분리
- [x] **V3** — 루트 편집기 UI `/trip/demo` (Day 탭·드래그·지도 핀/선·투표) — 목업 데이터
- [x] **V3-b** — 여행 만들기(표지) `/trip/new` (여행지 검색·지도 클릭 / 날짜 / 제목 자동제안) → 편집기로 연결, 여행지·날짜 수정 왕복
      · 2026-11-02 오너 지시로 **분위기(무드) 선택 칸 제거** — 데이터(`moodIds`)는 v1 때문에 빈 배열로 남김
- [x] **V3-c** — 숙소 전용 마커(🏠 알약형) + **전체 보기 탭**(Day별 색 구분·범례) + 목록 숙소 줄
- [x] **W1** — 기상청 단기예보 연동 (`/api/weather`, 격자변환·요약·캐시) + Day별 날씨 배지 + 날씨 화면효과(비/눈/흐림)
- [x] **W3** — 날씨를 **Open-Meteo 기본 + 기상청 덮어쓰기**로 전환 (키 없이도 16일치 동작)
- [x] **S1~S5** — 앱 안 키 설정 `/settings`, 진입 관문, 🔑 버튼, 지도 키 거부 화면 표시
- [x] **V5-a** — 일행 권한(`modules/party/permissions.ts`)·게스트 신원·권한 띠 + 모바일 앱 흐름
      · 2026-11-03 **폰 목업(`/phone`·`PhoneFrame`) 제거** — 오너 지시로 평범한 반응형 웹으로 간다.
      폰 확인은 브라우저 창을 좁히거나 실제 기기(cloudflared 터널)로 본다
- [x] **V5-b** — **초대 링크**: 발급·복사·폐기·재발급(`InviteSheet`) + 도착 검증 화면 `/join/[token]`
- [x] **V5-d** — **직접 검색해서 Day에 담기**(`StopSearchSheet`, 브라우저 자동완성 — 서버 키 불필요)
      + `Category` 에 `other` 추가 / 추천 전용 `CourseCategory` 분리
- [x] **홈 전환** — `/` 를 **v2 홈**으로, v1 데이트 코스는 `/date-course` 로 이사. 표지·v1 에 ‹ 홈으로
- [x] **디자인** — 오너 레퍼런스(드림코어) 기반 **꿈결 팔레트를 전 화면에 적용**.
      `tailwind.config.ts` 의 ink/muted/line/paper/brand 값 자체를 바꿨고(화면별 클래스 수정 아님),
      `DreamSky` 는 `app/layout.tsx` 에서 한 번만 마운트한다
- [x] **W4** — **지도 위 비·눈 이스터에그**(`MapWeather`). 연출 정의는 `modules/weather/scene.ts` 한 곳
- [ ] V4 — 추천(실데이터) → Day에 담기 + 저장 (**Supabase·Places 서버 키 필요**)
- [x] **V5-c** — 게스트 참여(닉네임 입력) · 일행 목록 · 투표자 표시
- [x] **V6-a** — **동선·이동시간**: 도보/차 토글 + 구간별 시간·거리 + 합계.
      키 없이는 직선거리 **추정치**(`· 추정` 으로 표시), 경로 서버 키가 있으면
      Routes API 가 **Day당 1콜**로 재어 실제 값으로 덮는다
      (`modules/trip/travel.ts`·`routesApi.ts`·`useTripTravel.ts`, `/api/trip/travel`)
- [x] **G1 — 동행 캐릭터 "구르미"** 채택(2026-11-04). 구름 → **슬라임**, 지도의 "내 위치" 마커도 구르미.
      날씨는 화면 배경이 아니라 **구르미 둘레**에 뜬다(맑음 🕶 · 비 ☂ · 눈 🧣). `?sky=rain|snow|clear` 로 미리보기
- [x] **브랜드** — 앱 이름 `구르미`(`modules/brand.ts`), 한 화면 표지 `/`, 파비콘·PWA 아이콘·`manifest`
- [x] **V6-b** — 장소 상세 시트 + **메모 편집**
- [x] **로컬 기록** — 장소별 메모·**사진 첨부/교체/삭제**(IndexedDB), Day별 **여행 기록 + 댓글**.
      ⚠️ **이 브라우저에만 저장**되고 일행에게 공유되지 않는다(Supabase 연결 후 서버로 옮김).
      여러 탭에서 쓰면 탭 잠금(Web Locks)으로 저장을 한 줄로 세우고 최신 값 위에 얹는다 — Web Locks 가 없는 오래된 브라우저에서만 동시 저장 경합이 남는다(`modules/trip/journal.ts`)
- [x] **다크/라이트 테마** 토글
- [ ] V6-c — 일행 관리(`member:manage`). 권한 **미리보기** 선택 상자까지 들어갔다(서버 권한은 아직 바뀌지 않음)
- [ ] V4 — 추천(실데이터) + 저장 (**Supabase·Places 서버 키 필요**)
- [ ] 장소별 혼잡도 — 데이터 출처 조사부터

## 검증

```bash
npm run typecheck   # 타입 0 에러
npm test            # vitest (현재 565개)
npm run build       # ⚠️ dev 서버를 끄고 돌린다
npm run check:secrets   # 커밋·푸시 전 필수 — 키가 추적 파일에 들어가지 않았는지
```

## 보안 메모

- 실제 키는 `.env.local`·`.runtime-keys.json`(앱 안 `/settings` 에서 입력)에만 두고 **둘 다 git 에서 제외**한다.
  저장소에는 빈 예시 `.env.example` 만 있다.
- `NEXT_PUBLIC_` 브라우저 지도 키는 설계상 브라우저에 보인다 — Google Cloud 의 **HTTP 리퍼러 제한**으로 보호한다.

> v1 코스 경로는 v2 편집기가 동작할 때까지 **그대로 살려둔다**(추가 방식). V4 완료 후 제거.
