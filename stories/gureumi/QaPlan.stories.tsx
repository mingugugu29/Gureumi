import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const checks = [
  { id: 'D1', priority: 'P0', task: '여행지 검색 후 선택', story: 'gureumi-destination--select-result', expected: '후보 선택 후 여행지 이름이 표시되고 onSelect에 좌표와 이름이 전달된다.', scope: '컴포넌트 / 고정 검색 데이터' },
  { id: 'D2', priority: 'P1', task: '검색 중·결과 없음', story: 'gureumi-destination--empty', expected: '대기·빈 결과 상태를 재현한다. Google 실제 UI의 문구·복구 동작은 실제 앱에서 별도 확인한다.', scope: '검색 경계 대체 / 실제 UX 미확인' },
  { id: 'D3', priority: 'P1', task: '검색 연결 실패', story: 'gureumi-destination--failure', expected: '오류와 대체 행동 안내가 보인다. 안내한 대체 행동을 해당 화면에서 실제 실행할 수 있는지는 앱에서 확인한다.', scope: '실제 AddressSearch 오류 UI' },
  { id: 'C1', priority: 'P0', task: '출발일 → 귀가일 선택', story: 'gureumi-calendar--select-and-reset', expected: '안내가 단계에 맞게 바뀌고 시작일·종료일이 정확하며 지난 날짜를 선택할 수 없다.', scope: '실제 달력 / 고정 날짜' },
  { id: 'C2', priority: 'P1', task: '당일치기·기간 재선택', story: 'gureumi-calendar--same-day', expected: '같은 날 출발·귀가가 가능하다. 기간 다시 고르기로 초기화한 후 다시 선택할 수 있다.', scope: '실제 달력' },
  { id: 'T1', priority: 'P1', task: '날짜별 일정 전환', story: 'gureumi-days--selection', expected: '클릭한 탭만 선택 상태가 되고 전체 탭으로 전환할 수 있다.', scope: '실제 DayTabs' },
  { id: 'R1', priority: 'P1', task: '모바일·긴 콘텐츠·다크', story: 'gureumi-days--many-days', expected: '375px / 1280px와 밝음 / 어두움에서 글자가 겹치지 않고 탭 가로 스크롤과 버튼 접근이 가능하다.', scope: '사람의 화면 검수 필요' },
  { id: 'A1', priority: 'P1', task: '키보드·접근성', story: 'gureumi-calendar--initial', expected: 'Tab·Shift+Tab·Enter로 조작하고 포커스를 볼 수 있다. Accessibility 결과와 읽기 순서를 함께 확인한다.', scope: '자동 검사 + 수동 검수 필요' },
  { id: 'E1', priority: 'P0', task: '실제 여행지·날짜 → 일정표', story: '', expected: '실제 앱에서 전주와 1박2일을 선택한 후 다음 버튼을 누르면 일정표에 여행지·날짜가 정확히 반영된다.', scope: '실제 앱 E2E / 미실행' },
  { id: 'E2', priority: 'P0', task: '검색 정확도·실제 API', story: '', expected: '실제 Google 후보의 주소와 선택 좌표가 일치하며 네트워크 실패 후 복구할 수 있다.', scope: '실제 앱 / 키와 네트워크 필요' },
];

function QaPlan() {
  const [results, setResults] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  return <main className="mx-auto max-w-5xl p-5 text-ink">
    <p className="text-xs font-semibold text-brand-700">GUREUMI · UX QA WORKSPACE</p>
    <h1 className="mt-2 text-3xl font-bold">구르미 UX QA 계획</h1>
    <p className="mt-3 text-muted">핵심 과업: 여행지와 여행 날짜를 선택해 일정표를 시작한다.</p>
    <div className="glass-card my-5 p-4"><h2 className="text-lg font-bold">검수하는 방법</h2><ol className="mt-2 list-decimal space-y-2 pl-5 text-sm"><li>아래 스토리를 열고 기대 결과를 확인하세요. 각 스토리의 Interactions에서 자동 시나리오도 확인할 수 있습니다.</li><li>도구 모음에서 테마를 바꾸고, 브라우저 개발자 도구로 375px / 1280px를 확인하세요.</li><li>직접 확인한 항목만 통과·실패로 변경하세요. 자동 시나리오 통과가 전체 사용자 경험의 통과를 의미하지 않습니다.</li><li>실제 API·일정표 라우팅은 제품에서 별도 검수하세요. P0 실패는 출시 전에 해결합니다.</li></ol><p className="mt-3 text-xs text-muted">결과 표시는 이 페이지를 연 동안만 유지됩니다. 새로고침하면 미확인으로 초기화돼요. 이 표는 자동 테스트 결과와 연동되지 않습니다.</p></div>
    <h2 className="mb-3 text-xl font-bold">과업별 체크리스트</h2>
    <div className="space-y-3">{checks.map(check => <section key={check.id} className="glass-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="font-semibold">{check.priority} · {check.id} · {check.task}</h3><select aria-label={`${check.id} 검수 결과`} value={results[check.id] || '미확인'} onChange={event => setResults({ ...results, [check.id]: event.target.value })} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"><option>미확인</option><option>통과</option><option>실패</option><option>차단됨</option></select></div>
      <p className="mt-2 text-sm leading-relaxed">통과 기준: {check.expected}</p><p className="mt-2 text-xs text-muted">확인 범위: {check.scope}</p>
      {check.story ? <a className="mt-3 inline-block text-sm font-semibold text-brand-700 underline" href={`./?path=/story/${check.story}`} target="_top">관련 스토리 열기 →</a> : <a className="mt-3 inline-block text-sm font-semibold text-brand-700 underline" href="https://gurumi.vercel.app/" target="_blank" rel="noreferrer">실제 구르미에서 확인 ↗</a>}
    </section>)}</div>
    <section className="glass-card mt-5 p-4"><h2 className="text-lg font-bold">문제 기록</h2><p className="my-2 text-sm text-muted">기록을 복사해 GitHub 이슈에 남기고, 수정 후 같은 스토리에서 재검수하세요.</p><label htmlFor="qa-notes" className="text-sm">검수 버전·환경·발견한 문제</label><textarea id="qa-notes" rows={9} value={notes} onChange={event => setNotes(event.target.value)} placeholder={'커밋 SHA / 검수자 / 검수일:\n대상 스토리 URL:\n환경: 375px / 밝음 / 브라우저\n재현 단계:\n실제 결과:\n기대 결과:\n스크린샷:\n수정 후 재검수:'} className="mt-2 w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink" /></section>
    <section className="mt-6 text-sm leading-relaxed text-muted"><h2 className="font-bold text-ink">원본과 검수 범위</h2><p>실제 컴포넌트·공통 스타일은 GitHub 저장소의 코드가 기준입니다. 스토리와 문서를 같은 PR에서 갱신하고 커밋 SHA·미리보기 URL을 기록하세요. Google 검색 위젯만 고정 데이터로 대체하며 실제 검색 UX와 API는 재현하지 않습니다. 전체 앱 통합·다중 사용자·저장은 이번 첫 QA 범위에 포함하지 않습니다.</p></section>
  </main>;
}
const meta = { id: 'gureumi-qa', title: 'UX QA/계획과 수동 체크리스트', component: QaPlan, parameters: { layout: 'fullscreen' } } satisfies Meta<typeof QaPlan>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Overview: Story = { name: '계획과 수동 체크리스트' };
