import { vars } from '@bud-design/tokens';

const VAR_NAME_RE = /^var\((--[^,)]+)/;
const HEX_8_RE = /^#([0-9a-f]{6})([0-9a-f]{2})$/i;
const RGBA_RE = /^rgba?\(\s*([^,]+),\s*([^,]+),\s*([^,)]+)(?:,\s*([^)]+))?\s*\)$/i;
const RGB_SPACE_RE = /^rgba?\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/]+)(?:\s*\/\s*([^)]+))?\s*\)$/i;

function sanitizeSvgAttr(value: string): string {
  return value.replace(/["'<>]/g, '').trim();
}

function resolveTokenValue(styles: CSSStyleDeclaration, tokenRef: string, depth = 0): string {
  const trimmed = tokenRef.trim();
  const match = VAR_NAME_RE.exec(trimmed);
  if (!match) return sanitizeSvgAttr(trimmed);
  if (depth >= 4) return '';

  const varName = match[1];
  if (!varName) return '';

  const value = styles.getPropertyValue(varName).trim();
  if (!value) return '';

  return VAR_NAME_RE.test(value)
    ? resolveTokenValue(styles, value, depth + 1)
    : sanitizeSvgAttr(value);
}

function parseAlpha(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const pct = Number.parseFloat(trimmed.slice(0, -1));
    if (Number.isFinite(pct)) return String(Math.round((pct / 100) * 1000) / 1000);
  }
  return trimmed;
}

function splitShadowColor(raw: string): { color: string; opacity: string } {
  const hex8 = HEX_8_RE.exec(raw);
  if (hex8 && hex8[1] && hex8[2]) {
    const alpha = Math.round((Number.parseInt(hex8[2], 16) / 255) * 1000) / 1000;
    return { color: `#${hex8[1]}`, opacity: String(alpha) };
  }

  const rgba = RGBA_RE.exec(raw);
  if (rgba && rgba[1] && rgba[2] && rgba[3]) {
    return {
      color: `rgb(${rgba[1].trim()},${rgba[2].trim()},${rgba[3].trim()})`,
      opacity: rgba[4] ? parseAlpha(rgba[4]) : '1',
    };
  }

  const rgbSpace = RGB_SPACE_RE.exec(raw);
  if (rgbSpace && rgbSpace[1] && rgbSpace[2] && rgbSpace[3]) {
    return {
      color: `rgb(${rgbSpace[1].trim()},${rgbSpace[2].trim()},${rgbSpace[3].trim()})`,
      opacity: rgbSpace[4] ? parseAlpha(rgbSpace[4]) : '1',
    };
  }

  return { color: raw, opacity: '1' };
}

/**
 * 접힌 사이드바 빈 영역에 표시할 펼침 커서(`40×40`, hotspot `20 18`)를
 * 현재 적용된 `@bud-design/tokens` 값으로 생성한다.
 * 토큰 값을 읽을 수 없으면 `undefined`를 반환해 CSS 기본 커서(`e-resize`)를 유지한다.
 */
export function buildSidebarExpandCursor(element: Element): string | undefined {
  if (typeof window === 'undefined') return undefined;

  const styles = window.getComputedStyle(element);
  const bg = resolveTokenValue(styles, vars.color.bg.hover);
  const arrow = resolveTokenValue(styles, vars.color.icon.primary);
  const shadowRaw = resolveTokenValue(styles, vars.shadowColor.overlay);

  if (!bg || !arrow || !shadowRaw) return undefined;

  const shadow = splitShadowColor(shadowRaw);
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none">',
    '<defs>',
    '<filter id="s" x="0" y="0" width="40" height="40" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">',
    `<feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="${shadow.color}" flood-opacity="${shadow.opacity}"/>`,
    '</filter>',
    '</defs>',
    `<g filter="url(#s)"><circle cx="20" cy="18" r="16" fill="${bg}"/></g>`,
    `<path d="M12.5007 18L27.084 18" stroke="${arrow}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="M21.6667 23.8332L27.5 17.9998L21.6667 12.1665" stroke="${arrow}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    '</svg>',
  ].join('');

  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 20 18, e-resize`;
}
