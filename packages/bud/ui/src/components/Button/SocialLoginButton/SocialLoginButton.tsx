import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from 'react';
import { KakaoIcon, NaverIcon } from '@bud-design/icons';
import { cx } from '../../../utils/cx';
import { pressEvents } from '../../../interactions/Press/PressEvents';
import * as styles from './SocialLoginButton.css';

export type SocialLoginButtonSocialType = 'kakao' | 'naver';

/** 서비스를 고르면 로고·라벨·배경이 함께 정해진다. 로고는 제공자 에셋 크기를 유지한다. */
const services = {
  kakao: { label: '카카오로 로그인', Logo: KakaoIcon },
  naver: { label: '네이버로 로그인', Logo: NaverIcon },
} as const;

type SocialLoginButtonOwnProps = {
  /** 인증 제공자. Figma Service 속성에 대응한다. */
  socialType: SocialLoginButtonSocialType;
  /** 라벨. 생략하면 서비스 기본 문구("카카오로 로그인" · "네이버로 로그인")를 사용한다. */
  children?: ReactNode;
  /** 누를 수 없다. 링크도 이동하지 않는다. */
  disabled?: boolean;
};

type OwnKeys = keyof SocialLoginButtonOwnProps;

export type SocialLoginButtonAsButtonProps = SocialLoginButtonOwnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, OwnKeys> & {
    href?: undefined;
    ref?: Ref<HTMLButtonElement>;
  };

export type SocialLoginButtonAsLinkProps = SocialLoginButtonOwnProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, OwnKeys | 'href'> & {
    /** 지정하면 이동 링크(`<a>`)로 렌더링한다. 인증 시작 주소로 바로 이동할 때 쓴다. */
    href: string;
    ref?: Ref<HTMLAnchorElement>;
  };

export type SocialLoginButtonProps = SocialLoginButtonAsButtonProps | SocialLoginButtonAsLinkProps;

export function SocialLoginButton(props: SocialLoginButtonProps) {
  const { socialType, children, disabled = false, className, onClick, ...rest } = props;
  const { label, Logo } = services[socialType];

  const content = (
    <>
      <span aria-hidden className={styles.logo}>
        <Logo />
      </span>
      {children ?? label}
    </>
  );

  const rootClassName = cx(styles.root, styles.socialType[socialType], className);

  if (props.href !== undefined) {
    const { href, ref, ...anchorRest } = rest as Omit<
      SocialLoginButtonAsLinkProps,
      OwnKeys | 'className' | 'onClick'
    >;
    return (
      <a
        {...anchorRest}
        {...pressEvents(anchorRest)}
        ref={ref}
        aria-disabled={disabled || undefined}
        // 비활성 링크는 이동하지 않고 탭 순서에서 빠진다.
        href={disabled ? undefined : href}
        role={disabled ? 'link' : undefined}
        tabIndex={disabled ? -1 : anchorRest.tabIndex}
        className={rootClassName}
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (disabled) {
            event.preventDefault();
            return;
          }
          (onClick as SocialLoginButtonAsLinkProps['onClick'])?.(event);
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
  } = rest as Omit<SocialLoginButtonAsButtonProps, OwnKeys | 'className' | 'onClick'>;
  return (
    <button
      {...buttonRest}
      {...pressEvents(buttonRest)}
      ref={ref}
      type={type}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      className={rootClassName}
      onClick={onClick as SocialLoginButtonAsButtonProps['onClick']}
    >
      {content}
    </button>
  );
}
