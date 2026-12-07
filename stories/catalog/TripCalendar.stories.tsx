import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import Component from '../../components/trip/TripCalendar';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-tripcalendar', title: '컴포넌트/여행/TripCalendar', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/trip/TripCalendar.tsx의 TripCalendar 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } } },
  beforeEach: installCatalogApi,
  args: { today: '2026-12-07', range: { start: '2026-12-12', end: '2026-12-14' }, onRangeChange: fn(), onOpenDay: fn(), planCount: () => 0 },
  render: function Example(args) { const [, updateArgs] = useArgs(); return <Component {...args} onRangeChange={range => { updateArgs({ range }); args.onRangeChange(range); }} />; },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
