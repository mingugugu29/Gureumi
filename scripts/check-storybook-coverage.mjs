import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(import.meta.dirname, '..');
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]);
}
const sources = files(join(root, 'components')).filter(path => path.endsWith('.tsx')).map(path => relative(root, path).replaceAll('\\', '/'));
const manifest = JSON.parse(readFileSync(join(root, 'stories/catalog/manifest.json'), 'utf8'));
const covered = new Set(manifest.map(item => item.source));
assert.deepEqual(sources.filter(path => !covered.has(path)), [], 'Storybook에서 빠진 컴포넌트 파일이 있습니다.');
assert.equal(new Set(manifest.map(item => item.id)).size, manifest.length, '컴포넌트 ID가 중복됩니다.');
const index = JSON.parse(readFileSync(join(root, 'storybook-static/index.json'), 'utf8'));
for (const item of manifest) assert.ok(index.entries[`${item.id}--default`], `빌드에서 누락: ${item.component}`);
console.log(`Storybook coverage: ${sources.length}/${sources.length} source files, ${manifest.length} component entries.`);
