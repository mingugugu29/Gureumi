import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import Component from '../../components/trip/RecommendSheet';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-recommendsheet', title: '컴포넌트/여행/RecommendSheet', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/trip/RecommendSheet.tsx의 RecommendSheet 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } } },
  beforeEach: installCatalogApi,
  args: { dayIndex: 1, stopCount: 2, busy: false, notice: null, mode: 'walk', radiusM: 2000, onModeChange: fn(), onRadiusChange: fn(), onPick: fn(), onAutoFill: fn(), onClose: fn() },
  render: function Example(args) { const [open, setOpen] = useState(false); return <><button type='button' className='btn-solid px-4 py-2' onClick={() => setOpen(true)}>RecommendSheet 열기</button>{open && <Component {...args} onClose={() => { setOpen(false); args.onClose?.(); }} />}</>; },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
export const Busy: Story = { name: '추천 중', args: { busy: true } };
export const Empty: Story = { name: '추천 안내', args: { notice: '조건에 맞는 장소가 없어요. 반경을 넓혀 주세요.' } };
