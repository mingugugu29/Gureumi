import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import Component from '../../components/trip/SaveTripControl';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-savetripcontrol', title: '컴포넌트/여행/SaveTripControl', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/trip/SaveTripControl.tsx의 SaveTripControl 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } } },
  beforeEach: installCatalogApi,
  args: { trip, recordKey: 'storybook-catalog-save', role: 'owner', saved: null, onSaved: fn() },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
export const Saved: Story = { name: '저장됨', args: { saved: { id: trip.id, updatedAt: '2026-12-07T00:00:00Z' } } };
export const Viewer: Story = { name: '내 여행으로 복사', args: { role: 'viewer', saved: { id: trip.id, updatedAt: '2026-12-07T00:00:00Z' } } };
