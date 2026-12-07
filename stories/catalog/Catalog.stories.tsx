import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import manifest from './manifest.json';

function Catalog() {
  const groups = [...new Set(manifest.map(item => item.title.split('/')[1]))];
  return <main className="mx-auto max-w-5xl p-6 text-ink">
    <p className="text-xs font-semibold text-brand-700">GUREUMI COMPONENT LIBRARY</p>
    <h1 className="mt-2 text-3xl font-bold">구르미 전체 컴포넌트</h1>
    <p className="mt-3 text-sm text-muted">실제 소스 60개 파일 · 컴포넌트 61개. 항목을 누르면 실제 UI, 입력 속성, 상태 예시를 볼 수 있어요.</p>
    <p className="mt-2 text-xs text-muted">앱의 공통 CSS와 디자인 토큰을 사용합니다. 카탈로그의 서버 응답·초대 링크는 예시이며 실제 사용자 데이터로 연결되지 않습니다. 모달은 열기 버튼을 눌러 확인하세요.</p>
    <div className="mt-5 flex flex-wrap gap-3"><a className="btn-solid px-4 py-2 text-sm" href="./?path=/story/gureumi-flow--start" target="_top">전체 사용 흐름 보기</a><a className="btn-glass px-4 py-2 text-sm" href="./?path=/story/gureumi-foundations--palette" target="_top">색상·버튼·유리 스타일 보기</a></div>
    {groups.map(group => <section key={group} className="mt-8"><h2 className="text-xl font-bold">{group}</h2><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{manifest.filter(item => item.title.split('/')[1] === group).map(item => <a key={item.id} href={`./?path=/docs/${item.id}--docs`} target="_top" className="glass-card block p-4 transition hover:bg-paper-soft"><h3 className="text-sm font-semibold">{item.component}</h3><p className="mt-1 break-all text-xs text-muted">{item.source}</p></a>)}</div></section>)}
  </main>;
}
const meta = { id: 'gureumi-catalog', title: '컴포넌트/00 전체 목록', component: Catalog, parameters: { layout: 'fullscreen' } } satisfies Meta<typeof Catalog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const All: Story = { name: '전체 61개 컴포넌트' };
