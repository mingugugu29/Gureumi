import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within } from 'storybook/test';
import TripMap from '../../.storybook/mocks/TripMap';
import RealTripMap from '../../components/trip/TripMap';
import { mockTripStartingOn } from '../../modules/trip/mock';
const trip = mockTripStartingOn('2026-12-12');
const meta = {
  id: 'gureumi-map', title: '구르미/지도', component: TripMap,
  parameters: { liveMaps: true, layout: 'fullscreen' },
  args: { base: trip.base, groups: trip.days.map(day => ({ dayId: day.id, dayIndex: day.dayIndex, stops: day.stops })) },
} satisfies Meta<typeof TripMap>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Connect: Story = { name: 'API 키 입력·실제 지도' };
export const CanvasLayout: Story = {
  name: '키 미입력·지도 영역 높이',
  parameters: { liveMaps: false },
  render: args => <RealTripMap {...args} />,
  play: async ({ canvasElement }) => {
    const map = within(canvasElement).getByTestId('trip-map-canvas');
    // 키가 없어도 지도 캔버스가 영역 전체를 차지해야 한다.
    await expect(map.getBoundingClientRect().height).toBeGreaterThan(0);
    await expect(map.getBoundingClientRect().width).toBeGreaterThan(0);
    await expect(Math.abs(map.getBoundingClientRect().height - map.parentElement!.getBoundingClientRect().height)).toBeLessThan(4);
  },
};
export const EmptyKey: Story = { name: '키 미입력 안내', play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByText('Google 지도 API 키 · 입력해서 실제 지도 연결'));
  await userEvent.click(canvas.getByRole('button', { name: '실제 지도 연결' }));
  await expect(canvas.getByRole('alert')).toHaveTextContent('API 키를 입력해 주세요.');
} };
