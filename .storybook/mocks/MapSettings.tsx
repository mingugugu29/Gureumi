import { useEffect, useState, type ReactNode } from 'react';
import type { MapRuntimeConfig } from '../../modules/map/runtimeConfig';

let config: MapRuntimeConfig = { browserKey: null, mapId: 'DEMO_MAP_ID' };
export function hasLiveMapKey() { return Boolean(config.browserKey); }
export function getMapConfig(): Promise<MapRuntimeConfig> { return Promise.resolve(config); }

export function MapSettings({ children }: { children: ReactNode }) {
  const [key, setKey] = useState('');
  const [mapId, setMapId] = useState('');
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => { config = { browserKey: null, mapId: 'DEMO_MAP_ID' }; }, []);
  function connect() {
    if (!key.trim()) { setError('Google 지도 브라우저 API 키를 입력해 주세요.'); return; }
    config = { browserKey: key.trim(), mapId: mapId.trim() || 'DEMO_MAP_ID' };
    setError('');
    setApplied(true);
    setKey('');
  }
  return <>
    <details className="border-b border-line bg-surface px-4 py-3 text-ink">
      <summary className="cursor-pointer text-sm font-semibold">Google 지도 API 키 {applied ? '· 실제 지도 사용' : '· 입력해서 실제 지도 연결'}</summary>
      <div className="mx-auto mt-3 max-w-xl space-y-3">
        <p className="text-xs text-muted">브라우저용 키를 입력하면 지도와 여행지 검색을 Google에 연결합니다. 키는 Google에 전달되며 API 사용료가 발생할 수 있어요. 파일·브라우저 저장소에는 저장하지 않습니다. 연결하면 현재 예시가 처음으로 돌아갑니다.</p>
        {!applied ? <>
          <label className="block text-xs">Google Maps 브라우저 API 키<input type="password" autoComplete="off" spellCheck={false} value={key} onChange={event => setKey(event.target.value)} className="mt-1 block w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink" /></label>
          <label className="block text-xs">Map ID (선택)<input autoComplete="off" value={mapId} onChange={event => setMapId(event.target.value)} placeholder="비워두면 DEMO_MAP_ID" className="mt-1 block w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink" /></label>
          <button type="button" onClick={connect} className="btn-solid px-4 py-2 text-sm">실제 지도 연결</button>
        </> : <p role="status" className="text-sm">키를 적용했어요. 지도에서 연결 결과를 확인해 주세요. 키를 바꾸거나 연결을 해제하려면 새로고침하세요.</p>}
        {error && <p role="alert" className="text-sm text-amber-700">{error}</p>}
        <p className="text-xs text-muted">Google Cloud에서 Maps JavaScript API와 Places API (New)를 활성화하고, 브라우저 키의 웹사이트 제한에 현재 주소를 허용해 주세요. (로컬: http://localhost:6006/* · 배포: https://mingugugu29.github.io/*) 서버용 비밀 키는 입력하지 마세요.</p>
      </div>
    </details>
    {/* shortcut: 앱 로더가 성공한 키를 캐시하므로 세션 중 키 교체는 새로고침, 반복 키 교체가 필요하면 로더를 개선한다. */}
    <div key={applied ? 'live' : 'fixture'}>{children}</div>
  </>;
}
