import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import Component from '../../components/companion/GurumiStage';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-gurumistage', title: '컴포넌트/구르미 캐릭터/GurumiStage', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/companion/GurumiStage.tsx의 GurumiStage 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } } },
  beforeEach: installCatalogApi,
  args: { layer: { clouds: 0, falling: null, orb: true }, mood: 'excited', prop: 'none', className: 'h-56 w-56', label: '설레는 구르미' },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
export const Rain: Story = { name: '비와 우산', args: { layer: { clouds: 3, falling: 'rain', orb: false }, mood: 'rainy', prop: 'umbrella' } };
export const Eating: Story = { name: '간식 먹기', args: { eating: true, snack: '🍙' } };
