import { backdropAnchorY, type DungeonProjection } from './dungeon-projection';
import type { DungeonScene } from './dungeon-scenes';
import { elements } from './game/dungeon/elements';
import type { ExpeditionRun } from './game/dungeon/expedition-state';

export function corridorLayout(width: number, height: number, aspect: number, zoom: number,
  floorY: number, travel: number) {
  const h = Math.max(height, width / aspect);
  const span = Math.ceil(h * aspect * zoom);
  const top = Math.round((height - h) * backdropAnchorY * zoom + floorY * (1 - zoom));
  const first = Math.floor(travel / span);
  return { top, span, height: Math.ceil(h * zoom), first, offset: -travel };
}

// Move one shared track. Recycle only the tile behind the camera, never the visible pair.
export function createCorridor(host: HTMLElement, scene: DungeonScene) {
  const track = document.createElement('div');
  track.className = 'cinema-track';
  const lights = scene.cinema!.lights;
  const sections = Array.from({ length: 3 }, () => {
    const section = document.createElement('div');
    section.className = 'cinema-section';
    section.style.backgroundImage = "url('" + scene.backdrop.url + "')";
    section.innerHTML = lights.map(([x,y], i) =>
      `<i style="left:${x*100}%;top:${y*100}%;animation-delay:-${i*.37}s"></i><b style="left:${x*100}%;top:${81+i%3*2}%"></b>`).join('');
    track.append(section);
    return section;
  });
  host.prepend(track);
  let lastLayout = '', lastOffset = NaN;
  return {
    remove: () => track.remove(),
    paint(width: number, height: number, zoom: number, floorY: number, travel: number, shift: number) {
      const { top, span, height: h, first, offset } = corridorLayout(width, height,
        scene.backdrop.width / scene.backdrop.height, zoom, floorY, travel);
      const key = [top,span,h,first].join();
      if (key !== lastLayout) {
        lastLayout = key;
        track.style.cssText = `top:${top}px;width:${span}px;height:${h}px`;
        for (let index = first-1; index <= first+1; index++) {
          const section = sections[(index % 3 + 3) % 3];
          section.style.left = index * 100 + '%';
          section.style.transform = index % 2 ? 'scaleX(-1)' : '';
        }
        lastOffset = NaN;
      }
      const x = offset - width * shift / 100;
      if (x !== lastOffset) track.style.transform = `translate3d(${x}px,0,0)`;
      lastOffset = x;
      let visible = 0;
      for (let index = first-1; index <= first+1; index++) {
        const section = sections[(index % 3 + 3) % 3];
        for (const [i, [u]] of lights.entries()) {
          const px = x + (index + (index % 2 ? 1-u : u))*span;
          const hidden = px < -span*.07 || px > width + span*.07;
          const glow = section.children[2*i] as HTMLElement;
          if (glow.hidden !== hidden) {
            glow.hidden = hidden;
            (section.children[2*i+1] as HTMLElement).hidden = hidden;
          }
          if (!hidden) visible++;
        }
      }
      return visible;
    },
  };
}

export function paintSkillLights(host: HTMLElement, run: ExpeditionRun, p: DungeonProjection,
  camera: number, width: number, quality: number) {
  let count = 0;
  const limit = quality >= 65 ? 3 : quality > 0 ? 1 : 0;
  for (let i = run.effects.length-1; i >= 0 && count < limit; i--) {
    const fx = run.effects[i];
    if (fx.until <= run.tick || !(fx.poison || fx.element || fx.kind === 'blast' || fx.kind === 'boss')) continue;
    const x = p.left + (fx.to.x-camera)*p.width;
    const size = Math.round(p.spriteWidth * Math.min(.26, .12 + fx.radius));
    if (x < -size/2 || x > width+size/2) continue;
    const light = host.children[count++] as HTMLElement ?? host.appendChild(document.createElement('i'));
    const color = fx.poison ? '#96e176' : fx.element ? elements[fx.element].color : '#ff9a48';
    const fade = Math.min(1, (fx.until-run.tick)/Math.max(1,fx.until-fx.started));
    light.style.cssText = `color:${color};width:${size}px;opacity:${fade*quality*.003};left:${Math.round(x)}px;top:${Math.round(p.top+fx.to.y*p.height)}px`;
  }
  for (let i = count; i < host.children.length; i++) (host.children[i] as HTMLElement).style.display = 'none';
  return count;
}
