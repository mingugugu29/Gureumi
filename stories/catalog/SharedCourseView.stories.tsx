import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useArgs } from 'storybook/preview-api';
import Component from '../../components/SharedCourseView';
import { installCatalogApi, installLocalCatalogApi } from '../../.storybook/mocks/catalogApi';
import { trip, day, stop, me, members, gurumi, legs, weather, course, invite, comments, commentState } from './fixtures';

const meta = {
  id: 'catalog-sharedcourseview', title: '컴포넌트/기본·코스/SharedCourseView', component: Component, tags: ['autodocs'],
  parameters: { nextjs: { appDirectory: true }, layout: 'padded', docs: { description: { component: "실제 components/SharedCourseView.tsx의 SharedCourseView 컴포넌트입니다. 서버 요청은 Storybook 예시 응답으로 대체합니다. 콜백은 Actions에서 확인할 수 있으며 제품 서버에는 반영되지 않습니다." } }, liveMaps: true },
  beforeEach: installCatalogApi,
  args: { course, emptyCategories: [] },
} satisfies Meta<typeof Component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { name: '기본' };
