import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const configKeys = ['layers', 'navigation', 'facilities', 'characters', 'occlusion', 'environment'];
const configName = (key) => 'lobby_' + key + '.json';
const isLoopback = (address) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);
const allowedHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);

async function bodyOf(request) {
  const chunks = [];
  let bytes = 0;
  for await (const part of request) {
    bytes += part.length;
    if (bytes > 1024 * 1024) throw new Error('설정이 너무 큽니다.');
    chunks.push(part);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export default defineConfig({
  build: {
    rollupOptions: {
      input: ['index.html', 'dev/lobby-3d/index.html'],
    },
  },
  plugins: [{
    name: 'local-lobby-editor',
    apply: 'serve',
    handleHotUpdate({ file }) {
      if (configKeys.some(key => file.replaceAll('\\', '/').endsWith('/src/lobby/' + configName(key)))) return [];
    },
    configureServer(server) {
      const project = server.config.root;
      const data = resolve(project, 'src/lobby');
      const configPath = (key) => resolve(data, configName(key));
      let applying = false;
      server.middlewares.use(async (request, response, next) => {
        const endpoint = request.url?.split('?')[0];
        if (!['/dev/lobby-editor', '/dev/lobby-editor/', '/dev/lobby-editor/index.html', '/__lobby_editor/config'].includes(endpoint)) return next();
        const send = (status, value) => {
          response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          response.end(JSON.stringify(value));
        };
        const origin = 'http://' + request.headers.host;
        let host;
        try { host = new URL(origin).hostname; } catch { return send(403, { error: '잘못된 로컬 주소입니다.' }); }
        if (!isLoopback(request.socket.remoteAddress) || !allowedHosts.has(host)) return send(403, { error: '로컬 편집기입니다.' });
        if (endpoint !== '/__lobby_editor/config') {
          request.url = '/dev/lobby-editor/index.html';
          return next();
        }
        if (request.method === 'GET') {
          try {
            const files = await Promise.all(configKeys.map(key => readFile(configPath(key), 'utf8')));
            return send(200, Object.fromEntries(configKeys.map((key, index) => [key, JSON.parse(files[index])])));
          } catch { return send(500, { error: '적용된 설정을 읽을 수 없습니다.' }); }
        }
        if (request.method !== 'PUT' || request.headers.origin !== origin || request.headers['x-lobby-editor'] !== '1'
          || !request.headers['content-type']?.startsWith('application/json')) return send(403, { error: '로컬 편집기에서 적용하세요.' });
        if (applying) return send(409, { error: '다른 편집기에서 적용 중입니다.' });
        applying = true;
        const changed = [];
        const staged = [];
        let previous = [];
        try {
          const { config, base } = await bodyOf(request);
          previous = await Promise.all(configKeys.map(key => readFile(configPath(key), 'utf8')));
          const current = Object.fromEntries(configKeys.map((key, index) => [key, JSON.parse(previous[index])]));
          if (JSON.stringify(current) !== base) return send(409, { error: '게임 적용본이 바뀌었습니다. 편집기를 새로고침한 뒤 다시 적용하세요.' });

          const { lobbyImages, validateLobby } = await server.ssrLoadModule('/src/lobby/config.ts');
          const { validateLobbyRoutes } = await server.ssrLoadModule('/src/game/ship.ts');
          const errors = validateLobby(config);
          if (!errors.length) errors.push(...validateLobbyRoutes(config));
          if (errors.length) return send(422, { error: errors.join(' ') });
          for (const path of new Set(lobbyImages(config))) {
            const info = await stat(resolve(project, 'public', '.' + path)).catch(() => undefined);
            if (!info?.isFile()) return send(422, { error: '이미지를 찾을 수 없습니다. ' + path });
          }

          const suffix = randomUUID().slice(0, 8);
          const backup = '.lobby-backups/' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + suffix;
          const backupDir = resolve(project, backup);
          await mkdir(backupDir, { recursive: true });
          await Promise.all(configKeys.map((key, index) => writeFile(resolve(backupDir, configName(key)), previous[index], { flag: 'wx' })));
          for (const key of configKeys) {
            const temporary = configPath(key) + '.' + suffix + '.tmp';
            staged.push(temporary);
            await writeFile(temporary, JSON.stringify(config[key], null, 2) + '\n', { flag: 'wx' });
          }
          for (const [index, key] of configKeys.entries()) {
            await rename(staged[index], configPath(key));
            changed.push(index);
          }
          return send(200, { backup });
        } catch (error) {
          const recovered = await Promise.allSettled(changed.map(index => writeFile(configPath(configKeys[index]), previous[index])));
          if (recovered.some(result => result.status === 'rejected')) {
            return send(500, { error: '일부 파일 복구에 실패했습니다. .lobby-backups에서 복구하세요.' });
          }
          return send(500, { error: error instanceof SyntaxError ? '편집 설정 JSON을 읽을 수 없습니다.' : '설정을 적용하지 못했습니다.' });
        } finally {
          await Promise.allSettled(staged.map(path => rm(path, { force: true })));
          applying = false;
        }
      });
    },
  }],
});
