import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import Component from '../../components/party/InviteRow';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-inviterow', title: '컴포넌트/일행과 초대/InviteRow', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/party/InviteRow.tsx의 InviteRow 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } } },
  beforeEach: installCatalogApi,
  args: { invite, busy: false, onRevoke: fn(), onReissue: fn() },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
export const Revoked: Story = { name: '해제된 링크', args: { invite: { ...invite, revokedAt: '2026-12-07T00:00:00Z' } } };
