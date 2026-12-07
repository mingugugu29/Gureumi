import { useEffect, useState, type MouseEvent } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { getRouter } from '@storybook/nextjs-vite/navigation.mock';
import { expect, userEvent, within, waitFor } from 'storybook/test';
import CoverPage from '../../app/page';
import TripCreateForm from '../../components/trip/TripCreateForm';
import RouteEditor from '../../components/trip/RouteEditor';
import { queryToDraft } from '../../modules/trip/draft';
import { mockTripStartingOn, tripFromDraft } from '../../modules/trip/mock';
import type { Trip } from '../../types';
import { useStorybookApi } from '../../.storybook/mocks/useStorybookApi';

function TravelFlow() {
  const [step, setStep] = useState<'home' | 'create' | 'itinerary'>('home');
  const [trip, setTrip] = useState<Trip | null>(null);
  const [place, setPlace] = useState('');
  const [notice, setNotice] = useState('');
  useStorybookApi();
  useEffect(() => {
    const router = getRouter();
    const navigate = (href: string) => {
      const url = new URL(href, window.location.origin);
      if (url.pathname === '/') { setStep('home'); return; }
      if (url.pathname === '/trip/new') { setStep('create'); return; }
      if (url.pathname === '/trip/demo') {
        const draft = queryToDraft(Object.fromEntries(url.searchParams));
        const today = new Date();
        const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        setTrip(draft ? { ...tripFromDraft(draft), id: 'storybook-trip' } : mockTripStartingOn(localDate));
        setPlace(draft?.placeName || '전주');
        setStep('itinerary');
        return;
      }
      setNotice('이 흐름은 여행 만들기와 일정표까지 연결했어요. 계정·서버 저장은 실제 앱에서 이용해 주세요.');
    };
    router.push.mockImplementation(navigate);
    router.replace.mockImplementation(navigate);
    router.back.mockImplementation(() => setStep('create'));
    return () => { router.push.mockReset(); router.replace.mockReset(); router.back.mockReset(); };
  }, []);
  function handleLink(event: MouseEvent<HTMLDivElement>) {
    const link = (event.target as Element).closest('a');
    if (!link || link.target === '_blank') return;
    const href = link.getAttribute('href');
    if (href?.startsWith('/')) { event.preventDefault(); event.stopPropagation(); getRouter().push(href); }
  }
  return <>
    <aside className="border-b border-line bg-surface px-4 py-3 text-sm text-ink">
      <p className="font-semibold">구르미 전체 사용 흐름</p><p className="mt-1 text-xs text-muted">홈 → 여행지·날짜 선택 → 일정표. API 키를 입력하면 실제 검색·지도를 사용합니다. 키가 없으면 전주 고정 데이터로 확인할 수 있어요. 저장·추천 등 서버 기능은 연결하지 않았습니다.</p>
      <nav aria-label="사용 흐름 단계" className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn-glass px-3 py-1 text-xs" aria-current={step === 'home' ? 'step' : undefined} onClick={() => setStep('home')}>1 홈</button>
        <button type="button" className="btn-glass px-3 py-1 text-xs" aria-current={step === 'create' ? 'step' : undefined} onClick={() => setStep('create')}>2 여행지·날짜 선택</button>
        <button type="button" disabled={!trip} className="btn-glass px-3 py-1 text-xs disabled:opacity-40" aria-current={step === 'itinerary' ? 'step' : undefined} onClick={() => setStep('itinerary')}>3 일정표</button>
      </nav>{notice && <p role="status" className="mt-2 text-xs text-muted">{notice}</p>}
    </aside>
    <div onClickCapture={handleLink}>
      {step === 'home' && <CoverPage />}
      {step === 'create' && <TripCreateForm />}
      {step === 'itinerary' && trip && <RouteEditor initialTrip={trip} recordKey="storybook-flow" baseLabel={place} partyMock={false} />}
    </div>
  </>;
}
const meta = { id: 'gureumi-flow', title: '구르미/전체 사용 흐름', component: TravelFlow, parameters: { layout: 'fullscreen', liveMaps: true, nextjs: { appDirectory: true } } } satisfies Meta<typeof TravelFlow>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Start: Story = { name: '홈부터 일정표까지' };
export const ConnectionCheck: Story = { name: '여행 생성 화면 연결 확인', play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole('link', { name: /새 여행 만들기/ }));
  await waitFor(() => expect(canvas.getByRole('heading', { name: '어디로 떠나세요?' })).toBeVisible());
  await userEvent.type(await canvas.findByRole('searchbox'), '전주');
  await userEvent.click(await canvas.findByRole('button', { name: /전주 한옥마을 ·/ }));
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  await userEvent.click(canvas.getByRole('button', { name: today }));
  await userEvent.click(canvas.getByRole('button', { name: today }));
  await userEvent.click(canvas.getByRole('button', { name: '다음 — 일정표 만들기' }));
  await waitFor(() => expect(canvas.getByRole('button', { name: '3 일정표' })).toHaveAttribute('aria-current', 'step'));
  await waitFor(() => expect(canvas.getByRole('button', { name: '직접 검색해서 추가' })).toBeVisible());
} };
