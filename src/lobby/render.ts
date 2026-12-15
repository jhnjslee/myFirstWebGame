import { imagePath, lobbyHeight as height, lobbyWidth as width, type LobbyConfig, type LobbyPoint } from './config';
import { sampleEnvironment, tracePolygon } from './geometry';

export function createLobbyRenderer(context: CanvasRenderingContext2D, invalidate: () => void) {
  const cache = new Map<string, HTMLImageElement>();
  function asset(url: string) {
    if (!imagePath(url)) return;
    let image = cache.get(url);
    if (!image) {
      image = new Image();
      image.addEventListener('load', invalidate, { once: true });
      cache.set(url, image);
      image.src = url;
    }
    return image.complete && image.naturalWidth ? image : undefined;
  }

  function drawLayer(layer: LobbyConfig['layers'][number]) {
    const image = asset(layer.image);
    if (!image) return;
    context.globalAlpha = layer.opacity;
    context.drawImage(image, layer.x, layer.y, width * layer.scale, height * layer.scale);
    context.globalAlpha = 1;
  }

  function drawSprite(image: HTMLImageElement, position: LobbyPoint, size: number, anchor: LobbyPoint,
    frames: number, frame: number, flip: boolean) {
    if (image.naturalWidth % frames !== 0) return;
    const frameWidth = image.naturalWidth / frames;
    const drawWidth = size * frameWidth / image.naturalHeight;
    context.save();
    context.translate(position.x, position.y);
    if (flip) context.scale(-1, 1);
    context.drawImage(image, frame * frameWidth, 0, frameWidth, image.naturalHeight,
      -drawWidth * anchor.x, -size * anchor.y, drawWidth, size);
    context.restore();
  }

  function render(config: LobbyConfig, time: number, controlled: string, player: LobbyPoint,
    drawPlayer: () => void, original: HTMLImageElement | undefined, showAll: boolean, motion: boolean) {
    context.fillStyle = '#151419';
    context.fillRect(0, 0, width, height);
    const entries: { depth: number; y: number; draw: () => void }[] = [];
    const add = (depth: number, draw: () => void, y = 0) => entries.push({ depth, y, draw });
    if (original?.naturalWidth) context.drawImage(original, 0, 0, width, height);
    else for (const layer of config.layers) {
      if (layer.enabled) add(layer.depth, () => drawLayer(layer));
    }
    if (!original) {
      for (const polygon of config.occlusion) {
        const layer = config.layers.find(candidate => candidate.id === polygon.layer);
        if (!polygon.enabled || !layer?.enabled) continue;
        add(polygon.depth, () => {
          context.save();
          tracePolygon(context, polygon.points);
          context.clip();
          drawLayer(layer);
          context.restore();
        });
      }
      for (const obj of config.environment.objects) {
        if (!obj.enabled || !obj.points.length || !config.environment.windows.length) continue;
        add(obj.depth, () => {
          const image = asset(obj.image);
          const sample = sampleEnvironment(obj, time / 1000, motion);
          if (!sample || obj.image && !image) return;
          const { position: point, frame } = sample;
          context.save();
          const windows = new Path2D();
          for (const { points } of config.environment.windows) {
            if (points.length < 3) continue;
            windows.moveTo(points[0].x, points[0].y);
            points.slice(1).forEach(({ x, y }) => windows.lineTo(x, y));
            windows.closePath();
          }
          context.clip(windows);
          if (image) drawSprite(image, point, obj.height, { x: .5, y: .5 }, obj.frames, frame, false);
          else {
            context.fillStyle = '#191938';
            context.beginPath();
            context.ellipse(point.x, point.y, obj.height * .95, obj.height * .25, -.15, 0, Math.PI * 2);
            context.moveTo(point.x, point.y);
            context.lineTo(point.x - obj.height * .25, point.y - obj.height * .85);
            context.lineTo(point.x + obj.height * .55, point.y);
            context.fill();
          }
          context.restore();
        });
      }
    }
    for (const actor of config.characters.actors) {
      if (!actor.visible || actor.height <= 0 || actor.frames < 1
        || !showAll && config.characters.hideControlled && actor.crew === controlled) continue;
      add(actor.depth, () => {
        const image = asset(actor.image);
        if (!image) return;
        const age = motion ? Math.floor(time * actor.fps / 1000) : 0;
        const frame = actor.loop ? age % actor.frames : Math.min(age, actor.frames - 1);
        context.globalAlpha = actor.opacity;
        context.fillStyle = '#0d081d62';
        context.beginPath();
        context.ellipse(actor.position.x + actor.shadow.x, actor.position.y + actor.shadow.y, actor.height * .24,
          actor.height * .068, 0, 0, Math.PI * 2);
        context.fill();
        drawSprite(image, actor.position, actor.height, actor.contact === 'seat' ? actor.seat : actor.feet, actor.frames, frame, actor.flip);
        context.globalAlpha = 1;
      }, actor.position.y);
    }
    add(30, drawPlayer, player.y);
    for (const entry of entries.sort((a, b) => a.depth - b.depth || a.y - b.y)) entry.draw();
  }

  return { render };
}
