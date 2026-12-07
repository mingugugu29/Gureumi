import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import Component from '../../components/trip/StopList';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-stoplist', title: '컴포넌트/여행/StopList', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/trip/StopList.tsx의 StopList 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } } },
  beforeEach: installCatalogApi,
  args: { stops: day.stops, legs, dayIndex: 1, role: 'owner', me, members, highlightedStopId: null, onMove: fn(), onVote: fn(), onDelete: fn(), onHighlight: fn(), onOpenDetail: fn() },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
export const Empty: Story = { name: '방문지 없음', args: { stops: [], legs: [] } };
export const Viewer: Story = { name: '보기 전용', args: { role: 'viewer' } };
