import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import { CommentComposer as Component } from '../../components/party/MemberComments';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-commentcomposer', title: '컴포넌트/일행과 초대/CommentComposer', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/party/MemberComments.tsx의 CommentComposer 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } } },
  beforeEach: installCatalogApi,
  args: { state: commentState },
  render: function Example(args) { const [draft, setDraft] = useState(''); return <Component {...args} state={{ ...args.state, draft, setDraft, send: async () => { setDraft(''); } }} />; },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
