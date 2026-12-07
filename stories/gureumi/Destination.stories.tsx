import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within, fn } from 'storybook/test';
import AddressSearch from '../../components/AddressSearch';

const meta = {
  id: 'gureumi-destination', title: '구르미/여행지 검색', component: AddressSearch, tags: ['autodocs'],
  parameters: { docs: { description: { component: '실제 AddressSearch를 사용합니다. Google 자동완성 경계의 입력·검색 결과만 고정 데이터로 대체합니다. 검색 중·빈 결과의 문구와 모양은 Google 실제 UI의 검수 근거가 아닙니다. 실제 API·주소 정확도는 앱에서 별도 확인하세요.' } } },
  args: { label: '여행지', hint: '도시·동네·숙소 이름으로 검색하세요.', onSelect: fn() },
  render: function Destination(args, context) {
    const [selected, setSelected] = useState('');
    return <div data-search-scenario={context.parameters.searchScenario ?? 'results'}><h1 className="mb-4 text-xl font-bold">여행지 선택</h1><p className="mb-4 text-xs text-muted">Google 검색은 고정 데이터로 대체한 QA 환경입니다.{context.parameters.searchScenario === 'error' && ' 현재는 검색 실패 시 안내를 보는 예시입니다.'}</p><AddressSearch {...args} onSelect={place => { setSelected(place.displayName || place.formattedAddress); args.onSelect(place); }} /><p role="status" className="mt-4 text-sm">선택한 여행지: {selected || '없음'}</p></div>;
  },
} satisfies Meta<typeof AddressSearch>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Initial: Story = { name: '검색 전' };
export const SelectResult: Story = { name: '검색·선택 자동 검증', play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.type(await canvas.findByRole('searchbox'), '전주');
  await userEvent.click(await canvas.findByRole('button', { name: /전주 한옥마을/ }));
  await expect(canvas.getByRole('status')).toHaveTextContent('선택한 여행지: 전주 한옥마을');
} };
export const Loading: Story = { name: '검색 중 (대체 데이터)', parameters: { searchScenario: 'loading' }, play: async ({ canvasElement }) => { await userEvent.type(await within(canvasElement).findByRole('searchbox'), '전주'); } };
export const Empty: Story = { name: '결과 없음 (대체 데이터)', parameters: { searchScenario: 'empty' }, play: async ({ canvasElement }) => { await userEvent.type(await within(canvasElement).findByRole('searchbox'), '없는장소'); } };
export const Failure: Story = { name: '검색 연결 실패 (의도된 오류 예시)', parameters: { searchScenario: 'error' } };
