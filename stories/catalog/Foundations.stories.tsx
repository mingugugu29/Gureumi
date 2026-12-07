import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const colors = ['surface', 'paper', 'paper-soft', 'ink', 'ink-soft', 'muted', 'muted-soft', 'line', 'brand-100', 'brand-300', 'brand-500', 'brand-700', 'status-on', 'status-up', 'status-down'];
function Colors() {
  return <section><h1 className="mb-2 text-2xl font-bold">구르미 디자인 토큰</h1><p className="mb-5 text-sm text-muted">styles/tokens.css의 실제 CSS 변수입니다. 상단 테마 메뉴로 밝음·어두움을 비교할 수 있어요.</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{colors.map(color => <div key={color} className="glass-card overflow-hidden"><div style={{ height: 72, background: `rgb(var(--${color}))` }} /><p className="p-3 text-xs">--{color}</p></div>)}</div></section>;
}
function Buttons() {
  return <section><h1 className="mb-5 text-2xl font-bold">버튼 재질과 상태</h1><p className="mb-5 text-sm text-muted">별도 Button 컴포넌트 대신 실제 styles/buttons.css의 btn-solid·btn-glass를 사용하는 앱 구조를 그대로 보여줍니다.</p><div className="flex flex-wrap gap-3"><button type="button" className="btn-solid px-5 py-3">주요 동작</button><button type="button" className="btn-glass px-5 py-3">보조 동작</button><button type="button" disabled className="btn-solid px-5 py-3">비활성</button><button type="button" className="btn-glass px-5 py-3"><span className="status-dot" />저장됨</button></div><div className="glass-card mt-6 p-5"><h2 className="font-semibold">유리 카드</h2><p className="mt-2 text-sm text-muted">앱 배경이 비치는 실제 glass-card 스타일입니다.</p></div></section>;
}
const meta = { id: 'gureumi-foundations', title: '컴포넌트/01 디자인 기초', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Palette: Story = { name: '색상 토큰', render: () => <Colors /> };
export const Materials: Story = { name: '버튼·유리 카드', render: () => <Buttons /> };
