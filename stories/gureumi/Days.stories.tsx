import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn, expect, within, userEvent } from 'storybook/test';
import DayTabs from '../../components/trip/DayTabs';
import type { Day } from '../../types';
const days: Day[] = Array.from({ length: 7 }, (_, i) => ({ id: `day-${i + 1}`, tripId: 'qa', dayIndex: i + 1, date: `2026-12-${String(12 + i).padStart(2, '0')}`, memo: null, stops: [], totalDistM: null }));
const meta = {
  id: 'gureumi-days', title: '구르미/일정 날짜 탭', component: DayTabs, tags: ['autodocs'],
  args: { days: days.slice(0, 3), selection: 'day-1', onSelect: fn() },
  render: function Tabs(args) { const [selection, setSelection] = useState(args.selection); return <><h1 className="mb-4 text-xl font-bold">날짜별 일정</h1><DayTabs {...args} selection={selection} onSelect={value => { setSelection(value); args.onSelect(value); }} /></>; },
} satisfies Meta<typeof DayTabs>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '3일 일정' };
export const ManyDays: Story = { name: '7일 일정·가로 스크롤', args: { days } };
export const AllDays: Story = { name: '전체 선택', args: { selection: 'ALL' } };
export const Selection: Story = { name: '탭 전환 자동 검증', play: async ({ canvasElement }) => { const canvas = within(canvasElement); await userEvent.click(canvas.getByRole('tab', { name: /Day2/ })); await expect(canvas.getByRole('tab', { name: /Day2/ })).toHaveAttribute('aria-selected', 'true'); await userEvent.click(canvas.getByRole('tab', { name: /전체/ })); await expect(canvas.getByRole('tab', { name: /전체/ })).toHaveAttribute('aria-selected', 'true'); } };
