import type { ComponentProps, ReactElement } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import * as styles from './IconButton.css';

export type IconButtonSize = 's' | 'm' | 'hug';
export type IconButtonSurface = 'transparent' | 'filled' | 'outline';
export type IconButtonTone = 'strong' | 'muted';
export type IconButtonPreset = 'compactOutline' | 'send';

type IconButtonAppearance =
  | {
      size?: IconButtonSize;
      surface?: 'transparent';
      /**
       * `surface="transparent"` 전용 아이콘 색 톤.
       * - `'strong'`: `color/icon/strong` 유지 (`size="s"` 기본)
       * - `'muted'`: `color/icon/default` → Hover 시 `color/icon/default-hover` (`size="m"` 기본)
       */
      tone?: IconButtonTone;
      hoverTone?: never;
      preset?: never;
    }
  | {
      size: 's';
      surface?: 'transparent';
      tone: 'muted';
      /** Hover에서 아이콘 색만 `color/icon/strong`으로 바꾼다. */
      hoverTone: 'strong';
      preset?: never;
    }
  | {
      size?: IconButtonSize;
      surface: 'filled' | 'outline';
      tone?: never;
      hoverTone?: never;
      preset?: never;
    }
  | { preset: IconButtonPreset; size?: never; surface?: never; tone?: never; hoverTone?: never };

type IconButtonName =
  | { 'aria-label': string; 'aria-labelledby'?: string }
  | { 'aria-label'?: string; 'aria-labelledby': string };

export type IconButtonProps = Omit<
  ComponentProps<'button'>,
  'children' | 'aria-label' | 'aria-labelledby'
> &
  IconButtonAppearance &
  IconButtonName & {
    /** 버튼의 이름은 별도로 지정한다. 아이콘은 장식으로 취급한다. */
    icon: ReactElement;
  };

export function IconButton({
  icon,
  size = 'm',
  surface = 'transparent',
  tone,
  hoverTone,
  preset,
  type = 'button',
  className,
  ...props
}: IconButtonProps) {
  const resolvedTone: IconButtonTone = tone ?? (size === 'm' ? 'muted' : 'strong');
  const isMutedTransparent =
    surface === 'transparent' && size !== 'hug' && resolvedTone === 'muted';
  const mutedHoverTone = size === 's' && hoverTone === 'strong' ? 'strong' : 'default';

  const appearance = preset
    ? styles.preset[preset]
    : cx(
        styles.size[size],
        size === 'hug' && surface === 'transparent' ? styles.assetSurface : styles.surface[surface],
        isMutedTransparent && styles.transparentMuted[mutedHoverTone],
      );

  return (
    <button
      {...props}
      {...pressEvents(props)}
      type={type}
      className={cx(styles.root, appearance, className)}
    >
      <span aria-hidden="true" className={styles.icon}>
        {icon}
      </span>
    </button>
  );
}
