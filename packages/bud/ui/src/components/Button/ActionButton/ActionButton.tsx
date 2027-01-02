import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from 'react';
import { cx } from '../../../utils/cx';
import type { LinkComponent } from '../../../utils/link';
import { Spinner, type SpinnerTone } from '../../Alert';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import * as styles from './ActionButton.css';

export type ActionButtonSize = 'xs' | 's' | 'm' | 'l' | 'xl' | 'modal';

export type ActionButtonVariant =
  | 'primary'
  | 'brandOutline'
  | 'neutralOutline'
  | 'ghost'
  | 'elevated'
  | 'gradient'
  | 'criticalSubtle';

export type ActionButtonIconPosition = 'leading' | 'trailing';

export type ActionButtonWidth = 'hug' | 'fill';

type ActionButtonOwnProps = {
  /** 버튼 라벨. 화면에 보이는 이름이 접근성 이름이 된다. */
  children: ReactNode;
  /** @default 'l' */
  size?: ActionButtonSize;
  /** @default 'primary' */
  variant?: ActionButtonVariant;
  /** 라벨 옆에 둘 아이콘. 색은 `currentColor`로 받는다. */
  icon?: ReactNode;
  /** @default 'leading' */
  iconPosition?: ActionButtonIconPosition;
  /** `hug`는 내용 너비, `fill`은 부모 너비를 채운다. @default 'hug' */
  width?: ActionButtonWidth;
  /** 조건이 채워지지 않아 누를 수 없다. 링크도 이동하지 않는다. */
  disabled?: boolean;
  /** 요청 응답을 기다린다. 너비를 유지하고 중복 실행을 막는다. */
  loading?: boolean;
};

export type ActionButtonAsButtonProps = ActionButtonOwnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof ActionButtonOwnProps | 'width'> & {
    href?: undefined;
    ref?: Ref<HTMLButtonElement>;
  };

export type ActionButtonAsLinkProps = ActionButtonOwnProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof ActionButtonOwnProps | 'href'> & {
    /** 지정하면 이동 링크(`<a>`)로 렌더링한다. */
    href: string;
    /** 링크를 그릴 컴포넌트 (예: `next/link`). Disabled는 `<a>`로 렌더링하고, Loading은 같은 링크를 유지한 채 이동만 막는다. @default 'a' */
    linkComponent?: LinkComponent;
    ref?: Ref<HTMLAnchorElement>;
  };

export type ActionButtonProps = ActionButtonAsButtonProps | ActionButtonAsLinkProps;

/** XS·S·M·Modal은 Loading 중 라벨을 숨기고 스피너만 보인다. L·XL은 앞 아이콘 자리에 스피너를 둔다. */
const spinnerReplacesLabel: Record<ActionButtonSize, boolean> = {
  xs: true,
  s: true,
  m: true,
  l: false,
  xl: false,
  modal: true,
};

/**
 * Loading 스피너 톤. Figma의 모든 Loading 버튼은 bg/unactive로 채워지고
 * 스피너는 icon/inverse 단색이다.
 * Ghost는 Figma에 Loading 시안이 없고 배경 없이 남으므로, 흰 스피너가 보이도록 Brand(icon/primary 단색)를 쓴다.
 */
const spinnerTone = (variant: ActionButtonVariant): SpinnerTone =>
  variant === 'ghost' ? 'brand' : 'inverse';

export function ActionButton(props: ActionButtonProps) {
  const {
    children,
    size = 'l',
    variant = 'primary',
    icon,
    iconPosition = 'leading',
    width = 'hug',
    disabled = false,
    loading = false,
    className,
    onClick,
    ...rest
  } = props;

  const inactive = disabled || loading;
  const hideLabel = loading && spinnerReplacesLabel[size];
  const hasTrailingIcon = Boolean(icon) && iconPosition === 'trailing';
  // L·XL Loading에서 앞 아이콘 자리가 비어 있었다면 스피너가 들어와도 너비를 유지한다.
  // fill은 너비가 부모에 맞춰져 있어 당길 필요가 없다.
  const shiftSize =
    loading &&
    !hideLabel &&
    width === 'hug' &&
    !(icon && iconPosition === 'leading') &&
    (size === 'l' || size === 'xl')
      ? size
      : undefined;
  // 맨 끝 요소(뒤 아이콘이 있으면 뒤 아이콘, 없으면 라벨)를 오른쪽 패딩 쪽으로 당긴다.
  const pullEnd = shiftSize && styles.contentPullEnd[shiftSize];

  const iconNode = (position: ActionButtonIconPosition) => {
    if (position === 'leading' && loading && !hideLabel) {
      // 앞 아이콘 자리(24)를 그대로 두고 가운데에 버튼 스피너(20)를 둔다. 아이콘이 있다가
      // Loading이 되어도 너비가 바뀌지 않는다.
      return (
        <span
          aria-hidden
          className={cx(
            styles.icon,
            styles.iconSize[size],
            size === 'l' && styles.leadingGapL,
            shiftSize && styles.spinnerPullStart[shiftSize],
          )}
        >
          <Spinner size="button" tone={spinnerTone(variant)} aria-hidden />
        </span>
      );
    }
    if (!icon || iconPosition !== position) return null;
    return (
      <span
        aria-hidden
        className={cx(
          styles.icon,
          styles.iconSize[size],
          position === 'leading' && size === 'l' && styles.leadingGapL,
          position === 'trailing' && size === 'xs' && styles.trailingGapXs,
          position === 'trailing' && pullEnd,
          hideLabel && styles.labelHidden,
        )}
      >
        {icon}
      </span>
    );
  };

  const content = (
    <>
      {iconNode('leading')}
      <span
        className={cx(styles.label, hideLabel && styles.labelHidden, !hasTrailingIcon && pullEnd)}
      >
        {children}
      </span>
      {iconNode('trailing')}
      {hideLabel && (
        <Spinner
          size="button"
          tone={spinnerTone(variant)}
          aria-hidden
          className={styles.spinnerCentered}
        />
      )}
    </>
  );

  const rootClassName = cx(
    styles.root,
    styles.size[size],
    styles.variant[variant],
    styles.width[width],
    size === 'modal' && variant === 'primary' && styles.modalPrimaryLabel,
    className,
  );

  const stateProps = {
    'aria-disabled': inactive || undefined,
    'aria-busy': loading || undefined,
  };

  if (props.href !== undefined) {
    const {
      href,
      linkComponent = 'a',
      ref,
      ...anchorRest
    } = rest as Omit<ActionButtonAsLinkProps, keyof ActionButtonOwnProps | 'className' | 'onClick'>;
    // 라우터 링크는 href가 필수라서, href를 빼는 Disabled는 <a>로 그린다.
    // Loading은 요소가 바뀌면 포커스를 잃으므로 같은 링크와 href를 두고 클릭만 막는다.
    const LinkElement = (disabled ? 'a' : linkComponent) as 'a';
    const removesHref = inactive && LinkElement === 'a';
    return (
      <LinkElement
        {...anchorRest}
        {...pressEvents(anchorRest)}
        {...stateProps}
        ref={ref}
        // 비활성 링크는 이동하지 않는다. Disabled는 탭 순서에서 빠지고,
        // Loading은 버튼과 같이 포커스를 유지한다(<a>는 href가 없으므로 tabIndex 0을 직접 준다).
        href={removesHref ? undefined : href}
        role={removesHref ? 'link' : undefined}
        tabIndex={disabled ? -1 : loading ? (anchorRest.tabIndex ?? 0) : anchorRest.tabIndex}
        className={rootClassName}
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (inactive) {
            event.preventDefault();
            return;
          }
          (onClick as ActionButtonAsLinkProps['onClick'])?.(event);
        }}
        // 가운데 버튼으로 새 탭을 여는 동작은 onClick으로 막을 수 없다.
        onAuxClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (inactive) {
            event.preventDefault();
            return;
          }
          anchorRest.onAuxClick?.(event);
        }}
      >
        {content}
      </LinkElement>
    );
  }

  const {
    type = 'button',
    ref,
    ...buttonRest
  } = rest as Omit<ActionButtonAsButtonProps, keyof ActionButtonOwnProps | 'className' | 'onClick'>;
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
        (onClick as ActionButtonAsButtonProps['onClick'])?.(event);
      }}
    >
      {content}
    </button>
  );
}
