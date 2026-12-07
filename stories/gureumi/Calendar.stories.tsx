import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within, fn } from 'storybook/test';
import TripCalendar from '../../components/trip/TripCalendar';

const meta = {
  id: 'gureumi-calendar', title: '구르미/여행 날짜 선택', component: TripCalendar, tags: ['autodocs'],
  parameters: { docs: { description: { component: '실제 TripCalendar. 오늘은 2026-12-07로 고정합니다. 출발일 → 귀가일 → 기간 안 날짜의 일정 열기 순서로 확인하세요. 기간을 바꾸려면 기간 다시 고르기를 누릅니다.' } } },
  args: { today: '2026-12-07', range: { start: '', end: '' }, onRangeChange: fn(), onOpenDay: fn(), planCount: () => 0 },
  render: function Calendar(args) {
    const [range, setRange] = useState(args.range);
    const [opened, setOpened] = useState('');
    return <><h1 className="mb-4 text-xl font-bold">여행 날짜 선택</h1><TripCalendar {...args} range={range} onRangeChange={r => { setRange(r); args.onRangeChange(r); }} onOpenDay={date => { setOpened(date); args.onOpenDay(date); }} /><p role="status" className="mt-4 text-sm">선택 기간: {range.start || '미선택'} ~ {range.end || '미선택'}{opened && ` · 일정 열기 요청: ${opened}`}</p></>;
  },
} satisfies Meta<typeof TripCalendar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Initial: Story = { name: '선택 전' };
export const Departure: Story = { name: '출발일 선택', args: { range: { start: '2026-12-12', end: '' } } };
export const Complete: Story = { name: '기간 선택 완료', args: { range: { start: '2026-12-12', end: '2026-12-14' } } };
export const SameDay: Story = { name: '당일치기', args: { range: { start: '2026-12-12', end: '2026-12-12' } } };
export const SelectAndReset: Story = {
  name: '기간 선택·초기화 자동 검증',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: '2026-12-06' })).toBeDisabled();
    await userEvent.click(canvas.getByRole('button', { name: '2026-12-12' }));
    await expect(canvas.getByText(/돌아오는 날을/)).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: '2026-12-14' }));
    await expect(canvas.getByRole('status')).toHaveTextContent('2026-12-12 ~ 2026-12-14');
    await userEvent.click(canvas.getByRole('button', { name: '기간 다시 고르기' }));
    await expect(canvas.getByRole('status')).toHaveTextContent('미선택 ~ 미선택');
  },
};
