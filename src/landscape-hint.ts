import './landscape-hint.css';

const hintDurationMs = 2800;

export function mountLandscapeHint() {
  const portrait = window.matchMedia('(orientation: portrait) and (any-pointer: coarse)');
  const hint = document.createElement('p');
  hint.className = 'landscape-hint';
  hint.setAttribute('role', 'status');
  document.body.append(hint);
  let timeout = 0;

  function update() {
    window.clearTimeout(timeout);
    hint.textContent = portrait.matches ? '기기를 가로로 돌리면 더 넓게 볼 수 있어요.' : '';
    if (portrait.matches) timeout = window.setTimeout(() => { hint.textContent = ''; }, hintDurationMs);
  }

  portrait.addEventListener('change', update);
  update();
}
