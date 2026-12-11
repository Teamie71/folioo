import type { ComponentProps, ReactElement } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import * as styles from './IconButton.css';

export type IconButtonSize = 's' | 'm' | 'hug';
export type IconButtonSurface = 'transparent' | 'filled' | 'outline';
export type IconButtonPreset = 'compactOutline' | 'send';

type IconButtonAppearance =
  | { size?: IconButtonSize; surface?: IconButtonSurface; preset?: never }
  | { preset: IconButtonPreset; size?: never; surface?: never };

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
  preset,
  type = 'button',
  className,
  ...props
}: IconButtonProps) {
  const appearance = preset
    ? styles.preset[preset]
    : cx(
        styles.size[size],
        size === 'hug' && surface === 'transparent' ? styles.assetSurface : styles.surface[surface],
        size === 'm' && surface === 'transparent' && styles.transparentMuted,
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
