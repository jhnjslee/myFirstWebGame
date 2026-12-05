const directions: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function menuControls(scope: HTMLElement) {
  return [...scope.querySelectorAll<HTMLElement>('button, a[href], select, input:is([type="checkbox"], [type="range"]), [data-menu-scroll]')]
    .filter((control) => control.tabIndex >= 0 && !control.matches(':disabled') && !control.closest('[hidden], [inert]'));
}

export function menuEntry(scope: HTMLElement) {
  const controls = menuControls(scope);
  const group = scope.querySelector('[data-menu-entry]');
  const preferred = controls.filter((control) => group?.contains(control));
  return preferred.find((control) => control.matches('[aria-pressed="true"], .primary')) ?? preferred[0] ?? controls[0];
}

export function handleMenuKey(event: KeyboardEvent, scope: HTMLElement) {
  const direction = directions[event.code];
  const space = event.code === 'Space' || event.key === ' ';
  if (!direction && !space) return;

  const controls = menuControls(scope);
  const current = controls.find((control) => control === document.activeElement);
  if (current?.matches('[data-menu-scroll]')) return;
  if (current?.matches('input[type="range"]') && (space || event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return;
  if (current instanceof HTMLSelectElement) {
    if (space) return;
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
      event.preventDefault();
      const step = event.code === 'ArrowUp' ? -1 : 1;
      const next = Math.max(0, Math.min(current.options.length - 1, current.selectedIndex + step));
      if (next !== current.selectedIndex) {
        current.selectedIndex = next;
        current.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
  }
  const entry = current ?? menuEntry(scope);
  if (!entry) return;

  event.preventDefault();
  if (space) {
    if (!event.repeat) {
      entry.focus();
      entry.click();
    }
    return;
  }
  if (!current) {
    entry.focus();
    return;
  }

  const [dx, dy] = direction;
  const bounds = (control: HTMLElement) =>
    ((dy && control.closest('[data-menu-row]')) || control).getBoundingClientRect();
  const origin = bounds(current);
  let next: HTMLElement | undefined;
  let distance = Infinity;
  for (const control of controls) {
    const rect = bounds(control);
    const x = rect.left + rect.width / 2 - origin.left - origin.width / 2;
    const y = rect.top + rect.height / 2 - origin.top - origin.height / 2;
    const along = dx * x + dy * y;
    const score = along + 2 * Math.abs(dy * x - dx * y);
    if (along <= 2 || score >= distance) continue;
    next = control;
    distance = score;
  }
  const fallback = (controls.indexOf(current) + dx + dy + controls.length) % controls.length;
  (next ?? controls[fallback]).focus();
}

export function replaceMenuList(list: HTMLElement, markup: string, fallback?: HTMLElement) {
  const focused = document.activeElement;
  const index = [...list.querySelectorAll('button')].findIndex((button) => button === focused);
  list.innerHTML = markup;
  if (index < 0) return;

  const buttons = [...list.querySelectorAll('button')];
  const same = buttons.find((button) => button.id === focused?.id && !button.disabled);
  const after = buttons.slice(index).find((button) => !button.disabled);
  const before = buttons.slice(0, index).reverse().find((button) => !button.disabled);
  (same ?? after ?? before ?? fallback)?.focus();
}
