import { createServer } from 'vite';

// Run from the target checkout. The real encounter caps and spawn data stay unchanged.
const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
});
const load = name => vite.ssrLoadModule('/src/game/dungeon/' + name + '.ts');
const { createExpedition, setCrew, readyExpedition, enterExpeditionRoom, tickExpedition, roomWaves } = await load('expedition');
const { simulateExpeditionStep } = await load('expedition-combat');
const random = () => .42;

function sample(count) {
  const run = createExpedition();
  ['giant', 'wanderer', 'diva'].forEach((crew, i) => setCrew(run, i + 1, crew));
  readyExpedition(run);
  enterExpeditionRoom(run, random);
  while (!run.enemies.length && run.tick < 500) tickExpedition(run, random);
  const first = run.enemies[0];
  if (!first) throw Error('Missing initial enemy');
  run.queue = [];
  run.enemies = Array.from({ length: count }, (_, i) => ({
    ...structuredClone(first), slot: i + 4, x: first.x + (i % 10) * .09,
    y: .53 + Math.floor(i / 10) * .032, hp: 99999, nextAttack: 99999,
  }));
  const wave = roomWaves(0)[0];
  const start = performance.now();
  for (let i = 0; i < 200; i++) {
    run.tick++;
    run.events = [];
    simulateExpeditionStep(run, wave, random);
  }
  return (performance.now() - start) / 200;
}

try {
  for (const count of [4, 25, 50, 100]) {
    sample(count);
    const samples = Array.from({ length: 11 }, () => sample(count));
    console.log(count, samples.sort((a, b) => a - b)[5].toFixed(5), 'ms/step');
  }
} finally {
  await vite.close();
}
