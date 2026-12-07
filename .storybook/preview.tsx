import { definePreview } from '@storybook/nextjs-vite'
import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import DreamSky from '../components/home/DreamSky';
import { MapSettings } from './mocks/MapSettings';

// 앱과 같은 전역 스타일(Tailwind + 글래스 디자인 층). 순서는 app/layout.tsx 와 동일하게 유지한다.
import '../app/globals.css';
import '../styles/tokens.css';
import '../styles/background.css';
import '../styles/glass.css';
import '../styles/buttons.css';
import '../styles/tabbar.css';
import '../styles/autocomplete.css';

export default definePreview({
  addons: [addonA11y(), addonDocs()],
  globalTypes: {
    theme: { description: '구르미 테마', toolbar: { icon: 'circlehollow', dynamicTitle: true, items: [{ value: 'light', title: '밝음' }, { value: 'dark', title: '어두움' }] } },
  },
  initialGlobals: { theme: 'light' },
  decorators: [(Story, context) => (
    <div className={context.globals.theme === 'dark' ? 'dark' : ''} style={{ position: 'relative', isolation: 'isolate', minHeight: '100vh' }}>
      <DreamSky />
      <div style={{ color: 'rgb(var(--ink))', minHeight: '100vh', padding: context.parameters.layout === 'fullscreen' ? 0 : 24 }}>
        <div style={{ maxWidth: context.parameters.layout === 'fullscreen' ? undefined : 560, margin: '0 auto' }}>{context.parameters.liveMaps ? <MapSettings><Story /></MapSettings> : <Story />}</div>
      </div>
    </div>
  )],
  parameters: {
    viewport: { options: { catalogMobile: { name: '모바일 390px', styles: { width: '390px', height: '844px' }, type: 'mobile' } } },
    options: { storySort: { order: ['구르미', ['전체 사용 흐름', '여행 만들기 화면', '일정표 화면', '여행지 검색', '여행 날짜 선택', '일정 날짜 탭']] } },
    controls: {
      matchers: {
       color: /(background|color)$/i,
       date: /Date$/i,
      },
    },
  },
});
