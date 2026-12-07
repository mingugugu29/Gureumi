import type { PlaceSelection } from '../../modules/location/geocode';
import { attachAutocomplete as attachLiveAutocomplete } from '../../modules/location/geocode';
import { hasLiveMapKey } from './MapSettings';

// Google 위젯 경계만 고정한다. 실제 검색 품질·Google UI는 제품에서 별도 검수한다.
export async function attachAutocomplete(container: HTMLElement, onSelect: (place: PlaceSelection) => void) {
  if (hasLiveMapKey()) return attachLiveAutocomplete(container, onSelect);
  const scenario = container.closest('[data-search-scenario]')?.getAttribute('data-search-scenario') ?? 'results';
  if (scenario === 'error') throw new Error('QA용 검색 연결 실패');
  const root = document.createElement('div');
  const input = document.createElement('input');
  input.type = 'search';
  input.setAttribute('aria-label', '여행지 검색 (Google 대체 데이터)');
  input.placeholder = '도시·동네·숙소 검색';
  input.className = 'w-full rounded-xl border border-line bg-surface px-3 py-3 text-ink';
  const result = document.createElement('div');
  result.setAttribute('aria-live', 'polite');
  input.addEventListener('input', () => {
    result.replaceChildren();
    if (!input.value.trim()) return;
    if (scenario === 'loading' || scenario === 'empty') {
      result.textContent = scenario === 'loading' ? '검색 중… (고정 상태)' : '검색 결과가 없어요 (고정 데이터)';
      return;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mt-2 w-full rounded-xl border border-line bg-surface p-3 text-left text-ink';
    button.textContent = '전주 한옥마을 · 전북특별자치도 전주시';
    button.onclick = () => {
      input.value = '전주 한옥마을';
      result.replaceChildren();
      onSelect({ location: { lat: 35.815, lng: 127.153 }, formattedAddress: '전북특별자치도 전주시', displayName: '전주 한옥마을', placeId: 'qa-jeonju' });
    };
    result.append(button);
  });
  root.append(input, result);
  container.append(root);
  return () => root.remove();
}
