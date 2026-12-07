import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import Component from '../../components/companion/GurumiBagSheet';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-gurumibagsheet', title: '컴포넌트/구르미 캐릭터/GurumiBagSheet', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/companion/GurumiBagSheet.tsx의 GurumiBagSheet 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } } },
  beforeEach: installCatalogApi,
  args: { bag: { items: { jeonju: ['catalog-trip'] } }, onClose: fn() },
  render: function Example(args) { const [open, setOpen] = useState(false); return <><button type='button' className='btn-solid px-4 py-2' onClick={() => setOpen(true)}>GurumiBagSheet 열기</button>{open && <Component {...args} onClose={() => { setOpen(false); args.onClose?.(); }} />}</>; },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
