import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import TripCreateForm from '../../components/trip/TripCreateForm';

const meta = {
  id: 'gureumi-create', title: '구르미/여행 만들기 화면', component: TripCreateForm,
  parameters: { layout: 'fullscreen', nextjs: { appDirectory: true }, docs: { description: { component: '실제 TripCreateForm 조합 화면. Google 검색은 고정 응답이며 달력의 오늘은 실제 기기 날짜를 따릅니다. Next 라우터는 Storybook 대체이므로 다음 버튼으로 실제 일정표에 이동하지 않습니다. 실제 라우팅은 QA 계획의 E1에서 별도 확인합니다.' } } },
  tags: ['autodocs'],
} satisfies Meta<typeof TripCreateForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Initial: Story = { name: '여행지·날짜 입력 시작' };
