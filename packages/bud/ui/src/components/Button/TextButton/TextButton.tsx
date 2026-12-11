import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from 'react';
import { cx } from '../../../utils/cx';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import * as styles from './TextButton.css';

export type TextButtonSize = 's' | 'm';

export type TextButtonColor = 'primary' | 'secondary';

export type TextButtonIconPosition = 'leading' | 'trailing';

/**
 * 사용처 전용 조합. 지정하면 `size`·`color`·`underline`을 대신한다.
 * - `revert`: 경험 정리 에이전트 채팅 "이전으로 되돌리기". Hover에 배경이 생기고 아이콘 색을 따로 쓴다.
 */
export type TextButtonPreset = 'revert';

type TextButtonBaseProps = {
  /** 버튼 라벨. 화면에 보이는 이름이 접근성 이름이 된다. */
  children: ReactNode;
  /** 라벨 옆에 둘 아이콘. 색은 `currentColor`로 받는다. */
  icon?: ReactNode;
  /** @default 'leading' */
  iconPosition?: TextButtonIconPosition;
  /** 조건이 채워지지 않아 누를 수 없다. 링크도 이동하지 않는다. */
  disabled?: boolean;
  /** 요청 응답을 기다린다. Disabled 외형으로 중복 실행을 막고 포커스는 유지한다. */
  loading?: boolean;
};

type TextButtonAppearanceProps =
  | {
      /** @default 'm' */
      size?: TextButtonSize;
      /** @default 'primary' */
      color?: TextButtonColor;
      /** 기본 상태부터 밑줄을 표시한다. @default false */
      underline?: boolean;
      preset?: undefined;
    }
  | {
      preset: TextButtonPreset;
      size?: never;
      color?: never;
      underline?: never;
    };

type TextButtonOwnProps = TextButtonBaseProps & TextButtonAppearanceProps;

type OwnKeys = keyof TextButtonBaseProps | 'size' | 'color' | 'underline' | 'preset';

export type TextButtonAsButtonProps = TextButtonOwnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, OwnKeys> & {
    href?: undefined;
    ref?: Ref<HTMLButtonElement>;
  };

export type TextButtonAsLinkProps = TextButtonOwnProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, OwnKeys | 'href'> & {
    /** 지정하면 이동 링크(`<a>`)로 렌더링한다. */
    href: string;
    ref?: Ref<HTMLAnchorElement>;
  };

export type TextButtonProps = TextButtonAsButtonProps | TextButtonAsLinkProps;

export function TextButton(props: TextButtonProps) {
  const {
    children,
    size = 'm',
    color = 'primary',
    underline = false,
    preset,
    icon,
    iconPosition = 'leading',
    disabled = false,
    loading = false,
    className,
    onClick,
    ...rest
  } = props;

  const inactive = disabled || loading;

  const iconNode = (position: TextButtonIconPosition) =>
    icon && iconPosition === position ? (
      <span aria-hidden className={cx(styles.icon, !preset && styles.iconSize[size])}>
        {icon}
      </span>
    ) : null;

  const content = (
    <>
      {iconNode('leading')}
      <span className={styles.label}>{children}</span>
      {iconNode('trailing')}
    </>
  );

  const rootClassName = cx(
    styles.root,
    preset
      ? styles[preset]
      : cx(
          styles.size[size],
          styles.color[color],
          size === 'm' && color === 'primary' && styles.mPrimaryWeight,
          underline && styles.underline,
        ),
    className,
  );

  const stateProps = {
    'aria-disabled': inactive || undefined,
    'aria-busy': loading || undefined,
  };

  if (props.href !== undefined) {
    const { href, ref, ...anchorRest } = rest as Omit<
      TextButtonAsLinkProps,
      OwnKeys | 'className' | 'onClick'
    >;
    return (
      <a
        {...anchorRest}
        {...pressEvents(anchorRest)}
        {...stateProps}
        ref={ref}
        // 비활성 링크는 이동하지 않는다. Disabled는 탭 순서에서 빠지고,
        // Loading은 버튼과 같이 포커스를 유지한다(href가 없으므로 tabIndex 0을 직접 준다).
        href={inactive ? undefined : href}
        role={inactive ? 'link' : undefined}
        tabIndex={disabled ? -1 : loading ? (anchorRest.tabIndex ?? 0) : anchorRest.tabIndex}
        className={rootClassName}
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (inactive) {
            event.preventDefault();
            return;
          }
          (onClick as TextButtonAsLinkProps['onClick'])?.(event);
        }}
      >
        {content}
      </a>
    );
  }

  const {
    type = 'button',
    ref,
    ...buttonRest
  } = rest as Omit<TextButtonAsButtonProps, OwnKeys | 'className' | 'onClick'>;
  return (
    <button
      {...buttonRest}
      {...pressEvents(buttonRest)}
      {...stateProps}
      ref={ref}
      type={type}
      // Disabled는 네이티브 disabled로 막는다. Loading은 포커스를 잃지 않도록 aria-busy로 막는다.
      disabled={disabled}
      className={rootClassName}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        if (inactive) {
          event.preventDefault();
          return;
        }
        (onClick as TextButtonAsButtonProps['onClick'])?.(event);
      }}
    >
      {content}
    </button>
  );
}
