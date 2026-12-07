import { trip, members, me, invite, comments } from '../../stories/catalog/fixtures';
import { KEY_SPECS } from '../../modules/settings/keySpec';
import { importableDays } from '../../modules/trip/importPlaces';
import { LOCAL_INDEX_KEY, LOCAL_TRIP_PREFIX, writeLocalTrip, findLocalSummary } from '../../modules/trip/localTrips';

// 컴포넌트 예시에서만 설치하고 스토리 전환 시 복원한다. 운영 서버에는 요청하지 않는다.
export function installCatalogApi() {
  const original = window.fetch;
  let invites = [invite];
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.origin);
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return original(input, init);
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    const path = url.pathname;
    if (path === '/api/settings/keys') return Response.json({ statuses: KEY_SPECS.map(spec => ({ id: spec.id, source: 'none', preview: '', length: 0 })) });
    if (path === '/api/settings/keys/test') return Response.json({ ok: false, message: '카탈로그의 연결 테스트는 실제 API를 호출하지 않습니다.' });
    if (path.endsWith('/members')) return Response.json({ members, me: { actor: me, role: 'owner', displayName: '나', joined: true } });
    if (path.includes('/comments')) return Response.json({ comments, canWrite: true });
    if (path.endsWith('/invites')) {
      if (method === 'POST') { const fresh = { ...invite, id: `catalog-${invites.length}`, token: 'storybook-example-token' }; invites = [...invites, fresh]; return Response.json({ invite: fresh }); }
      return Response.json({ invites });
    }
    if (path.includes('/invites/') && method === 'DELETE') { invites = invites.filter(item => item.id !== path.split('/').pop()); return Response.json({ ok: true }); }
    if (path === '/api/trips' && method === 'GET') return Response.json({ trips: [{ id: trip.id, title: trip.title, startDate: trip.startDate, endDate: trip.endDate, dayCount: trip.days.length, stopCount: trip.days.flatMap(day => day.stops).length }] });
    if (path.startsWith('/api/trips/') && method === 'GET') return Response.json({ trip, days: importableDays(trip), title: trip.title });
    if (path === '/api/community/routes') return Response.json({ routes: [] });
    if (path === '/api/weather') return Response.json({ days: [], sources: { overlay: null } });
    if (path === '/api/trip/travel') return Response.json({ available: false, note: '컴포넌트 예시에서는 추정치를 사용해요.' });
    if (path === '/api/feedback') return Response.json({ ok: true });
    if (path === '/api/course/save') return Response.json({ shareSlug: 'storybook-example' });
    if (path.includes('youtube')) return Response.json({ channels: [], places: [], videos: [] });
    return Response.json({ error: '컴포넌트 예시 데이터입니다. 이 서버 동작은 연결하지 않았어요.' }, { status: 503 });
  };
  return () => { window.fetch = original; };
}

export function installLocalCatalogApi() {
  const restoreApi = installCatalogApi();
  const localId = 'local_00000000-0000-4000-8000-000000000001';
  const keys = [LOCAL_INDEX_KEY, `${LOCAL_TRIP_PREFIX}${localId}`];
  const before = keys.map(key => localStorage.getItem(key));
  const result = writeLocalTrip(localStorage, localId, { ...trip, id: localId }, findLocalSummary(localStorage, localId)?.rev ?? null);
  if (!result.ok) { restoreApi(); throw new Error('컴포넌트 예시 여행을 브라우저 저장소에 준비하지 못했어요.'); }
  return () => {
    restoreApi();
    keys.forEach((key, i) => before[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, before[i]!));
  };
}
