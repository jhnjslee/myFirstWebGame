import { projectDungeonPoint, type DungeonProjection } from './dungeon-projection';
import { expeditionBalance as balance } from './game/dungeon/expedition-balance';
import type { ExpeditionRun } from './game/dungeon/expedition-state';

export function createDiagnostics(root: HTMLElement) {
  const output = document.createElement('pre');
  output.style.cssText = 'position:absolute;right:1%;top:18%;z-index:50;background:#100e0eef;color:#fff;padding:8px;font:12px/1.5 monospace;pointer-events:none;max-height:75%;overflow:auto';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:49';
  root.append(canvas, output);
  let frames = 0, since = performance.now(), previous: number | undefined;
  return {
    clear() { canvas.remove(); output.remove(); },
    update(run: ExpeditionRun, projection: DungeonProjection, camera: number, particles: number, now: number) {
      previous ??= camera;
      frames++;
      const dt = now - since;
      if (dt < 300) return;
      const x = (world: number) => Math.round(projection.left + (world - camera) * projection.width);
      const y = (depth: number) => Math.round(projection.top + depth * projection.height);
      canvas.width = root.clientWidth;
      canvas.height = root.clientHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.strokeStyle = '#61f5bf';
      ctx.strokeRect(0, y(balance.floor.top), canvas.width, y(balance.floor.bottom) - y(balance.floor.top));
      const rows = [
        `${(1000 * frames / dt).toFixed(1)} FPS · ${(dt / frames).toFixed(1)} ms · camera ${((camera-previous)*1000/dt).toFixed(3)}/s`,
        `party ${run.party.filter(u => u.hp > 0).length} lights ${root.querySelector<HTMLElement>('#dungeon-arena')?.dataset.lights ?? 0} enemy ${run.enemies.length} shot ${run.projectiles.length} fx ${particles} patrol x ${run.patrolX.toFixed(2)}`,
      ];
      for (const unit of [...run.party, ...run.enemies]) {
        const radius = 'crew' in unit ? balance.rally.separation / 2 : balance.enemy.separation / 2;
        ctx.beginPath();
        ctx.ellipse(x(unit.x), y(unit.y), radius * projection.width, radius * projection.height / balance.depthWeight, 0, 0, 2*Math.PI);
        ctx.stroke();
        ctx.fillStyle = '#ffbd58';
        ctx.fillRect(x(unit.x)-2, y(unit.y)-2, 4, 4);
      }
      for (const hero of run.party) {
        const foot = projectDungeonPoint({x: hero.x-camera, y: hero.y}, projection);
        const motion = root.querySelector<HTMLElement>(`#dungeon-units [data-crew="${hero.crew}"]`)?.dataset.motion;
        rows.push(`${hero.crew} ${motion} (${hero.x.toFixed(2)},${hero.y.toFixed(2)}) → ${Math.round(foot.x)},${Math.round(foot.y)} v=${Math.hypot(hero.velocity.x,hero.velocity.y).toFixed(2)} target=${hero.targetSlot ?? '-'}`,
          hero.skills.map((s,i) => s ? `${s.name} r=${s.reach} ${(Math.max(0,hero.ready[i]-run.tick)*balance.step).toFixed(1)}s` : '').join(' '));
      }
      output.textContent = rows.join('\n');
      previous = camera; since = now; frames = 0;
    },
  };
}
