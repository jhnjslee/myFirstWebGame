import { getTypographyPreview } from './preview';
import { defaults, normalizeSettings, studioKey, type Settings } from './settings';
import { refreshTypography } from '../typography';

const preview = getTypographyPreview();

function savedSettings(): Settings {
  try {
    const saved = localStorage.getItem(studioKey);
    return saved ? normalizeSettings(JSON.parse(saved)) : defaults();
  } catch { return defaults(); }
}

preview.apply(savedSettings());

function publishFontStatus(ready: boolean) {
  document.documentElement.dataset.galmuriStatus = ready ? 'ready' : 'fallback';
  document.documentElement.dataset.galmuriWeightStatus = ready ? '400,700' : 'fallback';
  refreshTypography();
}

export async function initializeTypography() {
  if (!('fonts' in document)) {
    publishFontStatus(false);
    return false;
  }

  let timer = 0;
  const fontLoads = Promise.all([
    document.fonts.load('400 16px "Galmuri11"', '한글 English 0123'),
    document.fonts.load('700 16px "Galmuri11"', '한글 English 0123'),
  ]).then((faces) => faces.every((loaded) => loaded.length > 0));
  const timeout = new Promise<false>((resolve) => { timer = window.setTimeout(() => resolve(false), 2500); });

  try {
    const loaded = await Promise.race([fontLoads, timeout]);
    publishFontStatus(loaded);
    if (!loaded) void fontLoads.then((lateLoad) => { if (lateLoad) publishFontStatus(true); }).catch(() => publishFontStatus(false));
    return loaded;
  } catch {
    publishFontStatus(false);
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export function galmuriStatusLabel() {
  return document.documentElement.dataset.galmuriStatus === 'ready'
    ? 'Galmuri11 · Regular 400 / Bold 700 · 한국어/English 로드됨'
    : document.documentElement.dataset.galmuriStatus === 'loading'
      ? 'Galmuri11 글꼴 로딩 중…'
      : 'Galmuri11 로드 실패 · 시스템 글꼴 대체 중';
}
