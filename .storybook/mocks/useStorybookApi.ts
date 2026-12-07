import { useEffect } from 'react';

export function useStorybookApi() {
  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.origin);
      if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return original(input, init);
      if (url.pathname === '/api/weather') return Response.json({ days: [], sources: { overlay: null } });
      if (url.pathname === '/api/trip/travel') return Response.json({ available: false, note: 'Storybook에서는 이동 거리 추정치를 사용해요.' });
      return Response.json({ error: '이 Storybook 흐름은 여행지·날짜 선택과 일정 편집까지만 연결되어 있어요.' }, { status: 503 });
    };
    return () => { window.fetch = original; };
  }, []);
}
