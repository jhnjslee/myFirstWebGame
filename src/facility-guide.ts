export function createFacilityGuide(name: string, action: string, icon: string, select: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'facility-guide';
  button.setAttribute('aria-label', name + ' · ' + action);
  button.addEventListener('click', select);

  const symbol = document.createElement('span');
  symbol.className = 'facility-guide-icon';
  symbol.setAttribute('aria-hidden', 'true');
  symbol.textContent = icon;
  const label = document.createElement('span');
  label.textContent = name;
  button.append(symbol, label);
  return button;
}
