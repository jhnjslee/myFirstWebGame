import './studio.css';
import { galmuriWeights } from './fonts';
import { englishPreview } from './language';
import { getTypographyPreview } from './preview';
import { galmuriStatusLabel } from './runtime';
import { colorIds, defaults, groupIds, groups, normalizeSettings, roleIds, roles, studioKey, type Color, type Group, type Role, type RoleSettings, type Settings } from './settings';

const colorNames: Record<Color, string> = {
  title: '메인 타이틀', heading: '제목', active: '활성 메뉴·수치', inactive: '비활성 메뉴', body: '본문',
  caption: '보조 설명', damage: '일반 데미지', critical: '치명타', warning: '위험·경고', heal: '회복',
  paperTitle: '양피지 제목', paperBody: '양피지 본문', paperCaption: '양피지 보조', paperEmphasis: '양피지 강조',
};
const samples = [
  ['title', '붉은장미해적단'], ['boss', '심해의 문지기'],
  ['stage', '안개 너머의 초원'], ['menu', '출항'],
  ['body', '왕실 해군 요새를 지나 숨겨진 보물창고를 찾아가세요.'],
  ['caption', '보조 설명 · 공격 간격 1.25초'],
  ['damage', '−128'], ['critical', '−384'],
] as const;

function savedSettings() {
  try {
    const text = localStorage.getItem(studioKey);
    return text ? normalizeSettings(JSON.parse(text)) : undefined;
  } catch { return undefined; }
}

export function mountTypographyStudio() {
  if (document.querySelector('#typography-studio')) return;
  const saved = savedSettings();
  let settings = saved ?? defaults();
  let role: Role = 'body';
  let started = Boolean(saved);
  let lastFocus: HTMLElement | undefined;
  const root = document.createElement('div');
  root.id = 'typography-studio';
  root.innerHTML = `<button type="button" class="type-launch" data-type-action="toggle" aria-keyshortcuts="F8" aria-controls="typography-panel" aria-expanded="false">Typography · F8</button>
    <aside id="typography-panel" aria-labelledby="typography-heading" hidden>
      <header><h2 id="typography-heading">Typography Studio</h2><button type="button" data-type-action="toggle" aria-label="닫기">×</button></header>
      <form>
        <label><input name="enabled" type="checkbox"> 게임에 미리보기 적용</label>
        <div class="type-groups">${groupIds.map((group) => `<fieldset><legend>${groups[group]}</legend>
          <label>${groups[group]} 굵기 <select name="weight-${group}"></select></label></fieldset>`).join('')}</div>
        <label>전체 크기 배율 <input name="scale" type="number" min="0.65" max="1.5" step="0.05"></label>
        <details open><summary>역할별 크기·자간·행간</summary>
          <label>텍스트 역할 <select name="role">${roleIds.map((id) => `<option value="${id}">${roles[id].label}</option>`).join('')}</select></label>
          <div class="type-columns"><label>크기 (px) <input name="size" type="number" min="8" max="96" step="1"></label>
          <label>자간 (px) <input name="spacing" type="number" min="-1" max="5" step="0.1"></label>
          <label>행간 <input name="leading" type="number" min="1" max="2.4" step="0.05"></label></div>
        </details>
        <details><summary>색상·그림자·외곽선</summary>
          <div class="type-columns type-colors">${colorIds.map((id) => `<label>${colorNames[id]} <input name="color-${id}" type="color"></label>`).join('')}</div>
          <div class="type-row"><label><input name="shadow" type="checkbox"> 제목 그림자</label><label>강도 <input name="shadowStrength" type="number" min="0" max="8" step="1"></label></div>
          <div class="type-row"><label><input name="outline" type="checkbox"> 전투 숫자 외곽선</label><label>두께 (px) <input name="outlineWidth" type="number" min="0" max="2" step="0.25"></label></div>
        </details>
        <output class="type-font-status" data-type-output="font" role="status"></output>
        <details><summary>타이틀·전투 견본</summary>
          <div class="type-samples">${samples.map(([id]) => `<p data-type-sample="${id}"></p>`).join('')}</div>
        </details>
        <div class="type-actions"><button type="button" data-type-action="save">저장</button><button type="button" data-type-action="reset">초기화</button>
          <button type="button" data-type-action="export">JSON 내보내기</button><label class="type-file">JSON 불러오기<input type="file" name="import" accept="application/json,.json"></label>
          <button type="button" data-type-action="measure">현재 화면 잘림 확인</button></div>
        <output class="type-message" data-type-output="message" role="status"></output>
      </form>
    </aside>`;
  document.body.append(root);
  const panel = root.querySelector<HTMLElement>('#typography-panel')!;
  const form = root.querySelector('form')!;
  const trigger = root.querySelector<HTMLButtonElement>('.type-launch')!;
  const find = <T extends HTMLInputElement | HTMLSelectElement = HTMLInputElement>(name: string) => form.elements.namedItem(name) as T;
  const tell = (message: string) => { root.querySelector<HTMLOutputElement>('[data-type-output=message]')!.textContent = message; };
  const preview = getTypographyPreview();
  const fontStatus = root.querySelector<HTMLOutputElement>('[data-type-output=font]')!;
  fontStatus.textContent = galmuriStatusLabel();
  new MutationObserver(() => { fontStatus.textContent = galmuriStatusLabel(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-galmuri-status'] });
  new MutationObserver(updateSamples)
    .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  function showRole() {
    find('role').value = role;
    for (const key of ['size', 'spacing', 'leading'] as const) find(key).value = String(settings.roles[role][key]);
  }

  function showWeights() {
    for (const group of groupIds) {
      const select = find<HTMLSelectElement>(`weight-${group}`);
      const weights: readonly number[] = galmuriWeights;
      select.replaceChildren(new Option('역할 기본 굵기', '0'), ...weights.map((weight) => new Option(String(weight), String(weight))));
      select.value = weights.includes(settings.weights[group]) ? String(settings.weights[group]) : '0';
    }
  }

  function showControls() {
    for (const key of ['enabled', 'shadow', 'outline'] as const) find(key).checked = settings[key];
    for (const key of ['scale', 'shadowStrength', 'outlineWidth'] as const) find(key).value = String(settings[key]);
    for (const key of colorIds) find(`color-${key}`).value = settings.colors[key];
    showRole();
    showWeights();
  }

  function apply() {
    preview.apply(settings);
    updateSamples();
  }

  function updateSamples() {
    for (const [id, ko] of samples) {
      const node = root.querySelector<HTMLElement>(`.type-samples [data-type-sample=${id}]`)!;
      const english = document.documentElement.lang === 'en';
      node.textContent = english ? englishPreview(ko) : ko;
      node.lang = english ? 'en' : 'ko';
    }
  }

  function dock() {
    const dialog = document.querySelector<HTMLDialogElement>('#pages dialog:modal');
    const target = dialog ?? document.body;
    if (root.parentElement !== target) {
      const focus = root.contains(document.activeElement) ? document.activeElement as HTMLElement : undefined;
      target.append(root);
      focus?.focus({ preventScroll: true });
    }
  }

  const modalObserver = new MutationObserver(dock);
  modalObserver.observe(document.querySelector('#pages')!, { attributes: true, attributeFilter: ['open'], subtree: true });

  function toggle(open = panel.hidden) {
    dock();
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) {
      lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
      if (!started) { started = true; apply(); }
      find('enabled').focus({ preventScroll: true });
    } else if (lastFocus?.isConnected && !root.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    else trigger.focus({ preventScroll: true });
  }

  document.addEventListener('keydown', (event) => {
    if (event.code !== 'F8' || event.repeat || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    toggle();
  }, { capture: true });
  root.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); toggle(false); }
  });

  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('input', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement) || input.name === 'import') return;
    const { name, value } = input;
    if (input instanceof HTMLInputElement && input.type === 'number' && (value === '' || !input.validity.valid)) return;
    if (name === 'role') { role = value as Role; showRole(); return; }
    if (name.startsWith('weight-')) settings.weights[name.slice(7) as Group] = Number(value);
    else if (name.startsWith('color-')) settings.colors[name.slice(6) as Color] = value;
    else if (name === 'enabled' || name === 'shadow' || name === 'outline') settings[name] = (input as HTMLInputElement).checked;
    else if (name === 'scale' || name === 'outlineWidth' || name === 'shadowStrength') settings[name] = Number(value);
    else settings.roles[role][name as keyof RoleSettings] = Number(value);
    apply();
  });

  function reportClipping() {
    const screen = document.querySelector(`#pages [data-screen="${document.body.dataset.page}"]:not([hidden])`);
    const clipped = Array.from(screen?.querySelectorAll<HTMLElement>('h1, h2, h3, button, p, small, strong, .facility-guide-name') ?? [])
      .filter((element) => {
        if (root.contains(element) || element.closest('.visually-hidden, [aria-hidden="true"]')
          || !element.textContent?.trim() || element.clientWidth === 0) return false;
        const css = getComputedStyle(element);
        return css.visibility !== 'hidden' && ((element.scrollWidth > element.clientWidth + 2 && /hidden|clip/.test(css.overflowX))
          || (element.scrollHeight > element.clientHeight + 2 && /hidden|clip/.test(css.overflowY)));
      });
    tell(clipped.length ? `잘림 후보 ${clipped.length}개 · ${clipped.slice(0, 4).map((element) => element.textContent!.trim()).join(' / ')}`
      : '현재 화면에서 텍스트 상자의 잘림을 찾지 못했습니다.');
  }

  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-type-action]');
    if (!button) return;
    const action = button.dataset.typeAction;
    if (action === 'toggle') toggle();
    if (action === 'measure') reportClipping();
    if (action === 'save') {
      try { localStorage.setItem(studioKey, JSON.stringify(settings)); tell('이 브라우저에 저장했습니다.'); }
      catch { tell('브라우저 저장소에 쓸 수 없습니다. JSON으로 내보낼 수 있습니다.'); }
    }
    if (action === 'reset') {
      settings = defaults();
      try { localStorage.removeItem(studioKey); } catch { /* local storage is optional */ }
      showControls(); apply(); tell('초기 설정으로 돌아왔습니다.');
    }
    if (action === 'export') {
      const file = new Blob([JSON.stringify({ version: 1, settings }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url; link.download = 'crimson-rose-typography.json'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });

  find('import').addEventListener('change', async (event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data?.version !== 1 || !data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) throw new Error();
      settings = normalizeSettings(data.settings);
      showControls(); apply(); tell('JSON 설정을 적용했습니다.');
    } catch { tell('Typography Studio에서 내보낸 버전 1 JSON을 선택해 주세요.'); }
    finally { input.value = ''; }
  });

  showControls();
  if (started) apply();
}
