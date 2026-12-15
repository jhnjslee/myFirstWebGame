import layers from './lobby_layers.json';
import navigation from './lobby_navigation.json';
import facilities from './lobby_facilities.json';
import characters from './lobby_characters.json';
import occlusion from './lobby_occlusion.json';
import environment from './lobby_environment.json';

export const lobbyDefaults = { layers, navigation, facilities, characters, occlusion, environment };
export type LobbyConfig = typeof lobbyDefaults;
export type LobbyPoint = { x: number; y: number };
export type LobbyFacility = LobbyConfig['facilities'][number];
export type LobbyCharacter = LobbyConfig['characters']['actors'][number];
export const lobbyKeys = ['layers', 'navigation', 'facilities', 'characters', 'occlusion', 'environment'] as const;
export const lobbyWidth = 1280;
export const lobbyHeight = 720;

export function imagePath(path: string) {
  return /^\/assets\/(?:[\p{L}\p{N}_ -]+\/)*[\p{L}\p{N}_ .-]+\.(png|webp|jpe?g|gif)$/iu.test(path)
    && !path.split('/').some((part) => part === '..' || part === '.');
}

export function lobbyImages(config: LobbyConfig) {
  return [...config.layers, ...config.characters.actors, ...config.environment.objects]
    .map(({ image }) => image).filter(Boolean);
}

export function validateLobby(raw: unknown): string[] {
  const problems: string[] = [];
  function check(value: unknown, template: unknown, path: string) {
    if (value === undefined && path.endsWith('.firstFrame')) return;
    if (Array.isArray(template)) {
      if (!Array.isArray(value) || value.length > 128) problems.push(path + ' 목록을 확인하세요.');
      else value.forEach((entry, index) => check(entry, template[0], path + '[' + index + ']'));
    } else if (template && typeof template === 'object') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) problems.push(path + ' 항목을 확인하세요.');
      else for (const [key, item] of Object.entries(template)) check((value as Record<string, unknown>)[key], item, path + '.' + key);
    } else if (typeof value !== typeof template || typeof value === 'number' && (!Number.isFinite(value) || Math.abs(value) > 10_000)
      || typeof value === 'string' && value.length > 300) problems.push(path + ' 값이 올바르지 않습니다.');
  }
  check(raw, lobbyDefaults, 'lobby');
  if (problems.length) return problems.slice(0, 12);
  const config = raw as LobbyConfig;
  const ordered = (points: LobbyPoint[]) => points.every((point, i) => i === 0 || point.y > points[i - 1].y);
  const idsMatch = (current: string[], expected: string[]) => current.slice().sort().join('|') === expected.slice().sort().join('|');
  if (!idsMatch(config.facilities.map(f => f.destination), facilities.map(f => f.destination))) problems.push('기존 시설 7곳을 모두 포함해야 합니다.');
  if (!idsMatch(config.characters.actors.map(a => a.id), characters.actors.map(a => a.id))) problems.push('캐릭터 4명을 모두 포함해야 합니다.');
  if (!idsMatch(config.navigation.floors.map(f => String(f.floor)), ['1', '2', '3'])) problems.push('각 층에는 이동 영역이 하나씩 필요합니다.');
  if (config.navigation.stairs.some(s => s.points.length < 3 || s.halfWidth < 14 || !ordered(s.points))) problems.push('계단에 위에서 아래 순서로 점 3개 이상과 폭 14 이상을 지정하세요.');
  if ([...config.navigation.floors, ...config.navigation.blocked, ...config.occlusion, ...config.environment.windows]
    .some(shape => shape.points.length < 3)) problems.push('영역과 마스크는 점이 3개 이상 필요합니다.');
  if (config.environment.objects.some(obj => obj.points.length < 2 || obj.speed <= 0 || obj.interval < 0)) problems.push('환경 오브젝트에 경로 두 점 이상, 양수 속도와 등장 간격이 필요합니다.');
  if (config.environment.objects.some(obj => !Number.isInteger(obj.firstFrame ?? 0)
    || (obj.firstFrame ?? 0) < 0 || (obj.firstFrame ?? 0) >= obj.frames)) problems.push('환경 스프라이트의 시작 프레임을 확인하세요.');
  for (const items of [config.layers, config.occlusion, config.navigation.stairs, config.navigation.blocked, config.environment.windows, config.environment.objects]) {
    if (new Set(items.map(item => item.id)).size !== items.length || items.some(item => !item.id.trim())) problems.push('같은 목록 안의 ID는 고유해야 합니다.');
  }
  if (config.occlusion.some(mask => !config.layers.some(layer => layer.id === mask.layer))) problems.push('가림 마스크의 원본 레이어를 확인하세요.');
  if (config.layers.some(layer => layer.scale <= 0 || layer.opacity < 0 || layer.opacity > 1)
    || config.facilities.some(room => room.width <= 0 || room.height <= 0 || room.radius <= 0)) problems.push('레이어 크기와 시설 범위는 양수, 투명도는 0~1이어야 합니다.');
  for (const actor of config.characters.actors) {
    if (!['feet', 'seat'].includes(actor.contact) || !['captain', 'wanderer', 'diva', 'giant'].includes(actor.crew)
      || ![1, 2, 3].includes(actor.floor) || actor.opacity < 0 || actor.opacity > 1 || actor.radius < 0
      || [actor.feet, actor.seat].some(({ x, y }) => x < 0 || x > 1 || y < 0 || y > 1)) problems.push(actor.label + ' 설정을 확인하세요.');
  }
  if ([...config.characters.actors, ...config.environment.objects].some(actor =>
    actor.height <= 0 || !Number.isInteger(actor.frames) || actor.frames < 1 || actor.frames > 64
    || actor.fps < 0 || actor.fps > 60 || actor.frames > 1 && actor.fps === 0)) problems.push('스프라이트 크기·프레임 수·FPS를 확인하세요.');
  if (config.layers.some(layer => !layer.image) || config.characters.actors.some(actor => !actor.image)
    || lobbyImages(config).some(path => !imagePath(path))) problems.push('이미지는 public/assets 아래의 로컬 이미지 경로를 사용하세요.');
  return problems;
}
