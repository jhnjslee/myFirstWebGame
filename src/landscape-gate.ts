import './landscape-gate.css';

export const portraitTouch = window.matchMedia('(orientation: portrait) and (any-pointer: coarse)');

export function mountLandscapeGate(onChange: (blocked: boolean) => void) {
  const dialog = document.createElement('dialog');
  dialog.className = 'landscape-gate';
  dialog.setAttribute('aria-labelledby', 'landscape-title');
  dialog.setAttribute('aria-describedby', 'landscape-description');
  dialog.innerHTML = `<div>
    <svg viewBox="0 0 88 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="21" y="28" width="51" height="27" rx="5"/><path d="M29 39v5M31 17a19 19 0 0 1 29-1m0-7v8h-8"/>
    </svg>
    <h1 id="landscape-title" tabindex="-1" autofocus>기기를 가로로 돌려 주세요</h1>
    <p id="landscape-description">가로 화면에서 붉은장미해적단을 플레이할 수 있습니다.</p>
  </div>`;
  document.body.append(dialog);
  dialog.addEventListener('cancel', (event) => event.preventDefault());

  function update() {
    const blocked = portraitTouch.matches;
    if (blocked && !dialog.open) {
      onChange(true);
      dialog.showModal();
    } else if (!blocked && dialog.open) {
      dialog.close();
      onChange(false);
    }
  }

  portraitTouch.addEventListener('change', update);
  update();
}
