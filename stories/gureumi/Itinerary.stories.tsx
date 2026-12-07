import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import RouteEditor from '../../components/trip/RouteEditor';
import { mockTripStartingOn } from '../../modules/trip/mock';
import { useStorybookApi } from '../../.storybook/mocks/useStorybookApi';
const meta = {
  id: 'gureumi-itinerary', title: '구르미/일정표 화면', component: RouteEditor,
  parameters: { layout: 'fullscreen', liveMaps: true, nextjs: { appDirectory: true }, docs: { description: { component: '실제 RouteEditor와 전주 샘플 장소. 키를 입력하면 실제 지도를 사용하며 저장·초대 기능은 연결하지 않습니다.' } } },
  args: { initialTrip: mockTripStartingOn('2026-12-12'), recordKey: 'storybook-sample', baseLabel: '전주', partyMock: false },
  render: function Itinerary(args) { useStorybookApi(); return <RouteEditor {...args} />; },
} satisfies Meta<typeof RouteEditor>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Sample: Story = { name: '전주 장소·일정·캐릭터' };
