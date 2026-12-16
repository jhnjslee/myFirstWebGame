export type CanvasTextRole = 'caption' | 'stage';

interface CanvasTextStyle {
  weight: number;
  scale: number;
  spacing: number;
  color: string;
  outline: number;
  shadow: number;
}

let canvasStyles: Record<CanvasTextRole, CanvasTextStyle> | undefined;
let translateLabel = (label: string) => label;
const changes = new EventTarget();

export function setTypographyPreview(styles: typeof canvasStyles) {
  canvasStyles = styles;
  refreshTypography();
}

export function setTypographyLanguage(translate: typeof translateLabel) {
  translateLabel = translate;
  refreshTypography();
}

export function refreshTypography() {
  changes.dispatchEvent(new Event('change'));
}

export function onTypographyChange(draw: () => void) {
  changes.addEventListener('change', draw);
  return () => changes.removeEventListener('change', draw);
}

export function typographyLabel(label: string) { return translateLabel(label); }

export function drawCanvasLabel(context: CanvasRenderingContext2D, role: CanvasTextRole, label: string,
  x: number, y: number, { size, color, stroke, width }: { size: number; color: string; stroke?: string; width?: number }) {
  const style = canvasStyles?.[role];
  context.save();
  context.font = `${style?.weight ?? 700} ${Math.max(8, Math.round(size * (style?.scale ?? 1)))}px "Galmuri11", sans-serif`;
  if (style) {
    if ('letterSpacing' in context) context.letterSpacing = `${style.spacing}px`;
    context.shadowColor = '#100b0b';
    context.shadowBlur = style.shadow;
  }
  const outline = style?.outline ?? width ?? 0;
  const text = translateLabel(label);
  if (outline) {
    context.lineWidth = outline * (style ? 2 : 1);
    context.strokeStyle = stroke ?? '#100b0b';
    if (style) context.lineJoin = 'round';
    context.strokeText(text, x, y);
  }
  context.fillStyle = style?.color ?? color;
  context.fillText(text, x, y);
  context.restore();
}
