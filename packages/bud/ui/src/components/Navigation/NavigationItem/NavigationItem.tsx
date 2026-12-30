import { ChevronRightIcon, type IconProps } from '@bud-design/icons';
import type { AnchorHTMLAttributes, ComponentType } from 'react';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import { cx } from '../../../utils/cx';
import type { LinkComponent } from '../../../utils/link';
import { Tooltip, type TooltipAlign } from '../../Alert/Tooltip/Tooltip';
import * as styles from './NavigationItem.css';

export type NavigationItemLayout = 'horizontal' | 'row' | 'icon';

type CommonProps = {
  label: string;
  className?: string;
  /** 링크를 그릴 컴포넌트 (예: `next/link`). 생략하면 `<a>`로 렌더링한다. @default 'a' */
  linkComponent?: LinkComponent;
};

type AvailableProps = Pick<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'onClick' | 'target' | 'rel'
> & {
  availability?: 'available';
  href: string;
  /** 상위 메뉴가 현재 경로를 판정한 결과를 전달한다. */
  current?: boolean;
  statusLabel?: never;
};

type AvailableLayout =
  | {
      layout: 'horizontal';
      leadingIcon?: never;
      iconSize?: never;
      showTrailingIcon?: never;
      tooltipAlign?: never;
      tooltipInteractive?: never;
    }
  | {
      layout?: 'row';
      leadingIcon: ComponentType<IconProps>;
      iconSize?: never;
      showTrailingIcon?: boolean;
      tooltipAlign?: never;
      tooltipInteractive?: never;
    }
  | {
      layout: 'icon';
      leadingIcon: ComponentType<IconProps>;
      /** 40px 영역 안에 배치하는 아이콘의 크기(px). */
      iconSize: number;
      showTrailingIcon?: never;
      /** 툴팁 가로 정렬. @default 'start' */
      tooltipAlign?: TooltipAlign;
      /** 툴팁 위 호버 유지 여부. 세로 아이콘 레일 겹침을 막기 위해 기본 false. @default false */
      tooltipInteractive?: boolean;
    };

type UnavailableProps = {
  layout?: 'row';
  availability: 'unavailable';
  leadingIcon: ComponentType<IconProps>;
  /** 준비중 문구를 화면에 표시할 때 지정한다. */
  statusLabel?: string;
  href?: never;
  current?: never;
  onClick?: never;
  target?: never;
  rel?: never;
  iconSize?: never;
  showTrailingIcon?: never;
};

export type NavigationItemProps = CommonProps &
  ((AvailableProps & AvailableLayout) | UnavailableProps);

export function NavigationItem(props: NavigationItemProps) {
  const { label, className } = props;

  if (props.availability === 'unavailable') {
    const { leadingIcon: LeadingIcon, statusLabel } = props;

    return (
      <span className={cx(styles.surface, styles.row, styles.unavailable, className)}>
        <span className={styles.rowIcon}>
          <LeadingIcon color="default" aria-hidden focusable={false} />
        </span>
        <span className={styles.rowLabel}>{label}</span>
        {statusLabel ? (
          <span className={styles.statusLabel}>{statusLabel}</span>
        ) : (
          <span className={styles.visuallyHidden}>준비중</span>
        )}
      </span>
    );
  }

  const { href, current, onClick, target, rel, linkComponent: LinkElement = 'a' } = props;
  const linkProps = {
    href,
    onClick,
    target,
    rel,
    'aria-current': current ? ('page' as const) : undefined,
  };

  if (props.layout === 'horizontal') {
    return (
      <LinkElement
        {...linkProps}
        {...pressEvents({})}
        className={cx(styles.surface, styles.horizontal, className)}
      >
        <span className={styles.horizontalReserve} aria-hidden>
          {label}
        </span>
        <span className={styles.horizontalLabel}>{label}</span>
      </LinkElement>
    );
  }

  const LeadingIcon = props.leadingIcon;
  const iconColor = current ? 'selected' : 'default';

  if (props.layout === 'icon') {
    return (
      <Tooltip
        label={label}
        align={props.tooltipAlign ?? 'start'}
        interactive={props.tooltipInteractive ?? false}
        trigger={({ 'aria-describedby': _description, ...triggerProps }) => (
          <LinkElement
            {...triggerProps}
            {...linkProps}
            {...pressEvents(triggerProps)}
            aria-label={label}
            className={cx(styles.surface, styles.icon, className)}
          >
            <span className={styles.iconArtwork} aria-hidden>
              <LeadingIcon
                color={iconColor}
                width={props.iconSize}
                height={props.iconSize}
                focusable={false}
              />
            </span>
          </LinkElement>
        )}
      />
    );
  }

  return (
    <LinkElement
      {...linkProps}
      {...pressEvents({})}
      className={cx(styles.surface, styles.row, className)}
    >
      <span className={cx(styles.rowLeadingIcon, styles.pressArtwork)}>
        <LeadingIcon color={iconColor} aria-hidden focusable={false} />
      </span>
      <span className={styles.rowLabel}>
        <span className={styles.rowLabelArtwork}>{label}</span>
      </span>
      {props.showTrailingIcon !== false && (
        <span className={cx(styles.rowTrailingIcon, styles.pressArtwork)}>
          <ChevronRightIcon color="default" aria-hidden focusable={false} />
        </span>
      )}
    </LinkElement>
  );
}
