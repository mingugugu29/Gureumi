import { defineMain } from '@storybook/nextjs-vite/node';
import { fileURLToPath } from 'node:url';

export default defineMain({
  "stories": [
    "../stories/gureumi/{Flow,Itinerary,Maps,Calendar,Destination,Days,TripCreate,QaPlan}.stories.tsx",
    "../stories/catalog/**/*.stories.tsx"
  ],
  "addons": [
    "@storybook/addon-a11y",
    "@storybook/addon-docs"
  ],
  "framework": "@storybook/nextjs-vite",
  "staticDirs": [
    "../public"
  ],
  viteFinal(config) {
    config.plugins = [...(config.plugins ?? []), {
      name: 'gureumi-storybook-map', enforce: 'pre',
      resolveId(source, importer) {
        if (source === './runtimeConfig' && importer?.replaceAll('\\', '/').endsWith('/modules/map/loader.ts')) {
          return fileURLToPath(new URL('./mocks/MapSettings.tsx', import.meta.url));
        }
        if (source === './TripMap' && importer?.replaceAll('\\', '/').includes('/components/trip/')) {
          return fileURLToPath(new URL('./mocks/TripMap.tsx', import.meta.url));
        }
      },
    }];
    // Storybook에서만 외부 Google 위젯을 대체한다. 제품 빌드에는 적용되지 않는다.
    const aliases = config.resolve?.alias ?? [];
    config.resolve = { ...config.resolve, alias: [
      { find: '@/modules/location/geocode', replacement: fileURLToPath(new URL('./mocks/geocode.ts', import.meta.url)) },
      ...(Array.isArray(aliases) ? aliases : Object.entries(aliases).map(([find, replacement]) => ({ find, replacement }))),
    ] };
    return config;
  },
});
