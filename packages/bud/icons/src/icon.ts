import { vars } from '@bud-design/tokens';
import type { CSSProperties, SVGProps } from 'react';

export const ICON_COLOR = {
  default: vars.color.icon.default,
  defaultHover: vars.color.icon.defaultHover,
  strong: vars.color.icon.strong,
  inverse: vars.color.icon.inverse,
  selected: vars.color.icon.selected,
  primary: vars.color.icon.primary,
  error: vars.color.bg.error,
} as const;

export type IconColor = keyof typeof ICON_COLOR;

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'color'> {
  /**
   * 아이콘 색상 토큰 (`@bud-design/tokens` `color/icon/*` + 상태 `error`).
   * 생략하면 부모 요소의 `currentColor`를 상속한다.
   */
  color?: IconColor;
}

export function resolveIconStyle(
  color: IconColor | undefined,
  style: CSSProperties | undefined,
  baseStyle?: CSSProperties,
): CSSProperties | undefined {
  if (!color && !baseStyle) return style;
  return {
    ...baseStyle,
    ...(color ? { color: ICON_COLOR[color] } : undefined),
    ...style,
  };
}
