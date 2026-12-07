# 구르미 Storybook

```sh
npm ci
npm run storybook
```

http://localhost:6006 에서 실행합니다.

- 전체 컴포넌트: `/?path=/story/gureumi-catalog--all`
- 홈 → 여행 만들기 → 일정표: `/?path=/story/gureumi-flow--start`
- 지도 API 키 입력: `/?path=/story/gureumi-map--connect`
- UX QA 계획: `/?path=/story/gureumi-qa--overview`

`catalog/`는 실제 `components/`의 60개 파일에서 가져온 61개 UI 컴포넌트를 문서화합니다. 코멘트 목록과 입력창은 개별 컴포넌트입니다. `gureumi/`는 조합 화면과 사용 흐름, QA 계획입니다. 제품과 같은 CSS·디자인 토큰·배경을 사용합니다.

서버·로그인·초대·저장은 Storybook 전용 예시 응답입니다. 지도 화면 상단에서 브라우저 API 키를 입력하면 실제 Google 지도와 검색을 사용할 수 있습니다. 키는 파일이나 브라우저 저장소에 저장하지 않습니다. 키를 바꾸려면 새로고침하세요. API 활성화·결제·리퍼러 제한은 Google Cloud에서 설정해야 합니다. 실제 키를 사용한 지도 검증은 별도로 필요합니다.

QA 페이지는 사용자가 직접 검수하는 계획이며 결과는 기본적으로 미확인입니다. 체크리스트·메모는 새로고침하면 초기화되므로 필요한 기록은 따로 복사하세요.

```sh
npm run typecheck
npm test
npm run build-storybook
node scripts/check-storybook-coverage.mjs
```

정적 산출물 `storybook-static/`, 실행 로그, 개인 API 키는 커밋하지 않습니다. Storybook 배포는 제품 배포와 별도로 구성해야 합니다.
