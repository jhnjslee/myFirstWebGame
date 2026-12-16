import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());

const { defaults, normalizeSettings } = await vite.ssrLoadModule('/src/typography/settings.ts');
const { nearestGalmuriWeight } = await vite.ssrLoadModule('/src/typography/fonts.ts');
const { englishPreview } = await vite.ssrLoadModule('/src/typography/language.ts');

test('a saved typography profile round-trips and bounds untrusted JSON fields', () => {
  const settings = defaults();
  settings.weights.numbers = 700;
  settings.roles.caption.spacing = .4;
  assert.deepEqual(normalizeSettings(JSON.parse(JSON.stringify(settings))), settings);
  const imported = normalizeSettings({ family: '__proto__', scale: 50, roles: { body: { size: 2 } }, colors: { title: 'url(unsafe)' } });
  assert.equal(Object.hasOwn(imported, 'family'), false);
  assert.equal(imported.scale, 1.5);
  assert.equal(imported.roles.body.size, 8);
  assert.equal(imported.colors.title, defaults().colors.title);
});

test('Galmuri resolves weights to the bundled regular and bold faces', () => {
  assert.equal(normalizeSettings({ weights: { title: 600 } }).weights.title, 0);
  assert.equal(nearestGalmuriWeight(400), 400);
  assert.equal(nearestGalmuriWeight(600), 700);
  assert.equal(nearestGalmuriWeight(900), 700);
});

test('English preview replaces exact labels and dynamic numbers without rewriting unknown copy', () => {
  assert.equal(englishPreview('언어'), 'Language');
  assert.equal(englishPreview('항해실 · 항로 선택'), 'Navigation Room · Choose Route');
  assert.equal(englishPreview('남은 적 12'), 'Enemies Left 12');
  assert.equal(englishPreview('1탄 · 안개 너머의 초원'), 'Stage 1 · Meadow Beyond the Mist');
  assert.equal(englishPreview('등록되지 않은 문장'), '등록되지 않은 문장');
});
