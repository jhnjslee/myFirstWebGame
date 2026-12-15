import { battleLayers, dungeonFieldMarkup, loadDungeonArt } from './dungeon-arena';
import { createChapterField } from './dungeon-chapter-field';
import { createCombatFeedback } from './dungeon-combat-feedback';
import { defaultDungeonFeel } from './dungeon-feel';
import { createHeroAnimator } from './dungeon-hero-motion';
import { dungeonProjection, followDungeonParty, setDungeonProjection, zoomDungeonProjection } from './dungeon-projection';
import { dungeonSceneFor } from './dungeon-scenes';
import { createDungeonSound } from './dungeon-sound';
import { defaultDungeonVfx, vfxRanges, vfxSettingKeys, vfxValue, type VfxSetting } from './dungeon-vfx-settings';
import { createWaveView } from './dungeon-wave-view';
import { enemyFor, rooms } from './game/dungeon/chapter';
import { buildWithCard, compatibleLink, resolveSkill } from './game/dungeon/expedition-build';
import { baseCards, linkCards, traitCards, type BaseId, type LinkId, type TraitId } from './game/dungeon/expedition-cards';
import { simulateExpeditionStep } from './game/dungeon/expedition-combat';
import { createExpedition, expeditionStep, setCrew } from './game/dungeon/expedition';
import type { ExpeditionRun } from './game/dungeon/expedition-state';
import type { Wave } from './game/dungeon/waves';
import './dungeon.css';
import './vfx-studio.css';

const root = document.querySelector<HTMLElement>('#vfx-studio')!;
const settings = { ...defaultDungeonVfx };
const studioFeel = { ...defaultDungeonFeel, effects: 100 };
const scene = dungeonSceneFor(0);
const animator = createHeroAnimator();
const field = createWaveView();
const sound = createDungeonSound();
const emptyWave: Wave = { interval: .5, cap: 20, patrols: [] };
const elements = ['ember', 'tide', 'gale', 'storm', 'venom', 'stone', 'dawn', 'dusk'] as const satisfies readonly TraitId[];
const playMs = 2900;
let soundOn = false;
const feedback = createCombatFeedback(root, studioFeel, settings, (cue) => { if (soundOn) sound.play(cue); });
const sliders = vfxSettingKeys.map((key) => {
  const { label, min, max, step, value } = vfxRanges[key];
  return `<label class="studio-range"><span>${label}</span><output for="studio-${key}">${value}</output>
    <input id="studio-${key}" data-setting="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
}).join('');

root.innerHTML = `<header class="studio-header"><h1>VFX Studio</h1><a href="/">갑판으로</a></header>
  <div class="studio-layout">
    <section class="studio-preview raid-shell expedition-shell" aria-label="전투 연출 미리보기">
      ${dungeonFieldMarkup(scene)}
      <div class="studio-caption"><strong id="studio-clip"></strong><span id="studio-count"></span></div>
    </section>
    <section class="studio-controls" aria-label="연출 설정">
      <div class="studio-entries">
        <label for="studio-stage">전장</label><select id="studio-stage">${rooms.map((room, index) => `<option value="${index}">${room.name}</option>`).join('')}</select>
        <label for="studio-skill">스킬</label><select id="studio-skill">${Object.entries(baseCards).map(([id, skill]) => `<option value="${id}">${skill.name}</option>`).join('')}</select>
        <label for="studio-link">연계</label><select id="studio-link"></select>
        <label for="studio-element">원소 특성</label><select id="studio-element"><option value="">고유 효과</option>
          ${elements.map((id) => `<option value="${id}">${traitCards[id].name}</option>`).join('')}</select>
      </div>
      ${sliders}
      <label class="studio-range"><span>적 등장 수</span><output for="studio-enemies">5</output>
        <input id="studio-enemies" min="1" max="20" type="range" value="5"></label>
    </section>
    <footer class="studio-actions">
      <button id="studio-play" type="button">재생</button>
      <label><input id="studio-repeat" type="checkbox" checked> 반복 재생</label>
      <label><input id="studio-sound" type="checkbox"> 효과음</label>
      <button id="studio-export" type="button">JSON 내보내기</button>
      <span id="studio-status" role="status"></span>
    </footer>
  </div>`;

const element = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
const arena = element('dungeon-arena');
const backdrop = createChapterField(element('dungeon-backdrop'));
const canvas = element<HTMLCanvasElement>('dungeon-spells');
const skillChoice = element<HTMLSelectElement>('studio-skill');
const linkChoice = element<HTMLSelectElement>('studio-link');
const traitChoice = element<HTMLSelectElement>('studio-element');
const stageChoice = element<HTMLSelectElement>('studio-stage');
const enemyCount = element<HTMLInputElement>('studio-enemies');
const repeat = element<HTMLInputElement>('studio-repeat');
const clipLabel = element('studio-clip');
const counter = element('studio-count');

let stage = 0;
let currentScene = scene;
let run: ExpeditionRun;
let camera = 0;
let projection = dungeonProjection(1, 1, scene.backdrop.width, scene.backdrop.height, scene.floor);
let elapsed = 0;
let age = 0;
let previous = 0;

function fillLinks() {
  const equipped = linkChoice.value;
  const compatible = (Object.keys(linkCards) as LinkId[]).filter((id) => compatibleLink(skillChoice.value as BaseId, id));
  linkChoice.innerHTML = '<option value="">연계 없음</option>' + compatible.map((id) => `<option value="${id}">${linkCards[id].name}</option>`).join('');
  if (compatible.includes(equipped as LinkId)) linkChoice.value = equipped;
}

function draw(events: ExpeditionRun['events'] = []) {
  const { layers, heroes } = battleLayers(run, currentScene, camera, settings.actorScale);
  animator.update(element('dungeon-units'), run, heroes, 260 / settings.animationSpeed, false, true, events);
  element('dungeon-shadows').innerHTML = layers.shadows;
  element('dungeon-feedback').innerHTML = layers.feedback;
  field.update(element('dungeon-enemies'), canvas, run, currentScene, projection, studioFeel.effects, camera, settings, feedback.particles, events);
}

function resize() {
  if (!arena.clientWidth || !arena.clientHeight) return;
  const { width, height } = currentScene.backdrop;
  projection = zoomDungeonProjection(dungeonProjection(arena.clientWidth, arena.clientHeight, width, height, currentScene.floor), settings.cameraZoom);
  camera = followDungeonParty(run.party, camera, projection, arena.clientWidth);
  setDungeonProjection(arena, projection);
  arena.style.setProperty('--map-zoom', String(Math.max(1, settings.cameraZoom)));
  backdrop.paint(stage, 20);
  draw();
}

function play() {
  field.clear();
  feedback.reset();
  const base = skillChoice.value as BaseId;
  const card = baseCards[base];
  const crew = card.crew;
  run = createExpedition();
  setCrew(run, 0, crew);
  let build = buildWithCard(run.builds[crew], { kind: 'base', index: 0 }, base);
  if (linkChoice.value) build = buildWithCard(build, { kind: 'link', index: 0 }, linkChoice.value as LinkId);
  if (traitChoice.value) build = buildWithCard(build, { kind: 'trait', index: 0 }, traitChoice.value as TraitId);
  const skill = resolveSkill(build, 0, run.inventory, run.growth[crew])!;
  const hero = run.party[0];
  Object.assign(hero, { skills: [skill, null, null], ready: [6, Infinity, Infinity], nextAttack: Infinity, pace: 0, hp: Math.ceil(hero.maxHp * .6) });
  run.phase = 'fighting';
  clipLabel.textContent = skill.name;
  run.enemies = Array.from({ length: enemyCount.valueAsNumber }, (_, index) => {
    const kind = index % 5 === 4 ? 'shield' : 'navy';
    const stats = enemyFor(kind);
    const y = hero.y + Math.round(index / 2) * (index % 2 ? -1 : 1) * .013;
    const x = hero.x + Math.min(.45, skill.reach * .72) + Math.floor(index / 9) * .045;
    const hp = index % 4 === 0 ? Math.min(14, stats.hp) : stats.hp;
    return { x, y, kind, stats, hp, maxHp: stats.hp, slot: ++run.serial, armor: stats.armor, shield: 0, statuses: {},
      hitUntil: 0, pace: 0, nextAttack: Infinity, attackCount: 0, velocity: { x: 0, y: 0 }, facing: 'left' };
  });
  age = elapsed = 0;
  stage = Number(stageChoice.value);
  currentScene = dungeonSceneFor(stage);
  resize();
}

function frame(now: number) {
  const delta = previous ? Math.min(now - previous, 85) : 0;
  previous = now;
  if (age < playMs) {
    age += delta * settings.animationSpeed;
    elapsed += delta * settings.animationSpeed;
    const events: ExpeditionRun['events'] = [];
    let stepped = false;
    while (elapsed >= expeditionStep * 1000) {
      elapsed -= expeditionStep * 1000;
      simulateExpeditionStep(run, emptyWave, () => .34);
      if (run.events.some(({ kind }) => kind === 'skill')) run.party[0].ready[0] = Infinity;
      events.push(...run.events);
      stepped = true;
    }
    if (stepped) {
      feedback.play(run, events, camera);
      draw(events);
    } else field.paintEffects(canvas, run, projection, studioFeel.effects, camera, settings, feedback.particles, elapsed / (expeditionStep * 1000));
  } else if (repeat.checked) play();
  const summary = `적 ${run.enemies.length} · 파티클 ${feedback.particles.size()}`;
  if (counter.textContent !== summary) counter.textContent = summary;
  requestAnimationFrame(frame);
}

function exportSettings() {
  const data = { version: 1, scene: stage, skill: skillChoice.value, link: linkChoice.value || null,
    trait: traitChoice.value || null, enemyCount: enemyCount.valueAsNumber, repeat: repeat.checked, settings };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `crimson-rose-vfx-${data.skill}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  element('studio-status').textContent = 'JSON 다운로드 시작';
}

root.addEventListener('input', (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const key = input.dataset.setting as VfxSetting | undefined;
  if (key) {
    settings[key] = vfxValue(key, input.valueAsNumber);
    if (key === 'actorScale' || key === 'cameraZoom') resize();
  }
  const output = root.querySelector<HTMLOutputElement>(`output[for="${input.id}"]`);
  if (output) output.value = input.value;
});
skillChoice.addEventListener('change', () => { fillLinks(); play(); });
for (const control of [linkChoice, traitChoice, stageChoice, enemyCount]) control.addEventListener('change', play);
element<HTMLInputElement>('studio-sound').addEventListener('change', (event) => {
  soundOn = (event.target as HTMLInputElement).checked;
  if (soundOn) sound.play('ready');
});
element('studio-play').addEventListener('click', play);
element('studio-export').addEventListener('click', exportSettings);
fillLinks();
play();
new ResizeObserver(resize).observe(arena);
void loadDungeonArt().then(() => draw());
requestAnimationFrame(frame);
